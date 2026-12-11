import { buildPushPayload, type PushSubscription as WebPushSubscription, type VapidKeys } from '@block65/webcrypto-web-push';

export interface PushEnv {
  DB: D1Database;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  DEFAULT_TZ_OFFSET_MINUTES?: string;
}

export interface StoredPushSubscription {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushNotificationPayload {
  title: string;
  body?: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
  badgeCount?: number;
}

export interface PushSendSummary {
  configured: boolean;
  total: number;
  sent: number;
  failed: number;
  removed: number;
}

export function getVapidKeys(env: PushEnv): VapidKeys | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;

  return {
    subject: env.VAPID_SUBJECT?.trim() || 'mailto:notificacoes@lp-agenda.app',
    publicKey,
    privateKey
  };
}

export function formatLocalIsoForOffset(date: Date, tzOffsetMinutes: number): string {
  const shifted = new Date(date.getTime() + tzOffsetMinutes * 60_000);
  return shifted.toISOString().slice(0, 16);
}

export async function getEffectiveTzOffsetMinutes(db: D1Database, env: PushEnv): Promise<number> {
  const fallback = Number.isFinite(Number(env.DEFAULT_TZ_OFFSET_MINUTES))
    ? Number(env.DEFAULT_TZ_OFFSET_MINUTES)
    : -180; // Default: America/Sao_Paulo (UTC-3)

  try {
    const row = await db
      .prepare('SELECT tz_offset_minutes FROM push_subscriptions ORDER BY updated_at DESC, created_at DESC LIMIT 1')
      .first<{ tz_offset_minutes: number | null }>();
    if (row && typeof row.tz_offset_minutes === 'number' && Number.isFinite(row.tz_offset_minutes)) {
      return row.tz_offset_minutes;
    }
  } catch {
    // Migration 0003 might not have been applied yet
  }

  return fallback;
}

async function sendToSubscription(
  sub: StoredPushSubscription,
  payload: PushNotificationPayload,
  vapid: VapidKeys
): Promise<{ ok: boolean; status: number; expired: boolean }> {
  const subscription: WebPushSubscription = {
    endpoint: sub.endpoint,
    expirationTime: null,
    keys: {
      p256dh: sub.p256dh,
      auth: sub.auth
    }
  };

  const built = await buildPushPayload(
    {
      data: JSON.stringify({
        title: payload.title,
        body: payload.body ?? '',
        url: payload.url || '/',
        tag: payload.tag || 'lp-agenda-reminder',
        icon: payload.icon || '/icons/icon-192.png',
        badge: payload.badge || '/icons/icon-192.png',
        ...(typeof payload.badgeCount === 'number' ? { badgeCount: payload.badgeCount } : {})
      }),
      options: {
        ttl: 60 * 60 * 12,
        urgency: 'high',
        ...(payload.tag ? { topic: payload.tag.slice(0, 32) } : {})
      }
    },
    subscription,
    vapid
  );

  const response = await fetch(sub.endpoint, {
    method: built.method,
    headers: built.headers,
    body: built.body
  });

  const expired = response.status === 404 || response.status === 410;
  return { ok: response.ok, status: response.status, expired };
}

export async function broadcastPush(
  db: D1Database,
  env: PushEnv,
  payload: PushNotificationPayload,
  targetEndpoint?: string
): Promise<PushSendSummary> {
  const vapid = getVapidKeys(env);
  if (!vapid) {
    return { configured: false, total: 0, sent: 0, failed: 0, removed: 0 };
  }

  const query = targetEndpoint
    ? db.prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE endpoint = ?').bind(targetEndpoint)
    : db.prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions');

  const res = await query.all<StoredPushSubscription>();
  const subs = (res.results || []).filter((s) => s.endpoint && s.p256dh && s.auth);

  if (subs.length === 0) {
    return { configured: true, total: 0, sent: 0, failed: 0, removed: 0 };
  }

  let sent = 0;
  let failed = 0;
  const expiredEndpoints: string[] = [];

  await Promise.all(
    subs.map(async (sub) => {
      try {
        const result = await sendToSubscription(sub, payload, vapid);
        if (result.ok) {
          sent++;
        } else {
          failed++;
          if (result.expired) {
            expiredEndpoints.push(sub.endpoint);
          }
        }
      } catch {
        failed++;
      }
    })
  );

  if (expiredEndpoints.length > 0) {
    await db.batch(
      expiredEndpoints.map((ep) => db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').bind(ep))
    );
  }

  return {
    configured: true,
    total: subs.length,
    sent,
    failed,
    removed: expiredEndpoints.length
  };
}
