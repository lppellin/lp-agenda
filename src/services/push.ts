export interface PushServerStatus {
  configured: boolean;
  publicKey: string;
  subscriptionCount: number;
  reachable: boolean;
}

export interface PushClientStatus {
  platform: 'ios' | 'android' | 'desktop';
  platformLabel: string;
  isIOS: boolean;
  isStandalone: boolean;
  isSecureContext: boolean;
  isSupported: boolean;
  requiresIosInstall: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  endpoint: string | null;
  server: PushServerStatus;
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const iOSUa = /iPad|iPhone|iPod/.test(ua);
  const iPadDesktop = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return iOSUa || iPadDesktop;
}

export function isAndroidDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent || '');
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
}

export function detectPlatform(): { platform: 'ios' | 'android' | 'desktop'; label: string } {
  if (isIOSDevice()) {
    return {
      platform: 'ios',
      label: isStandalonePwa() ? 'iOS (PWA instalado)' : 'iOS (Safari)'
    };
  }
  if (isAndroidDevice()) {
    return {
      platform: 'android',
      label: isStandalonePwa() ? 'Android (PWA)' : 'Android (Navegador)'
    };
  }
  return {
    platform: 'desktop',
    label: isStandalonePwa() ? 'Desktop (PWA)' : 'Desktop (Navegador)'
  };
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function fetchPushServerStatus(): Promise<PushServerStatus> {
  try {
    const res = await fetch('/api/push/public-key');
    if (!res.ok) {
      return { configured: false, publicKey: '', subscriptionCount: 0, reachable: false };
    }
    const data = (await res.json()) as {
      configured?: boolean;
      publicKey?: string;
      subscriptionCount?: number;
    };
    return {
      configured: Boolean(data.configured && data.publicKey),
      publicKey: data.publicKey || '',
      subscriptionCount: Number(data.subscriptionCount || 0),
      reachable: true
    };
  } catch {
    return { configured: false, publicKey: '', subscriptionCount: 0, reachable: false };
  }
}

export async function getPushClientStatus(): Promise<PushClientStatus> {
  const { platform, label } = detectPlatform();
  const ios = platform === 'ios';
  const standalone = isStandalonePwa();
  const secure = typeof window !== 'undefined' ? window.isSecureContext : false;
  const supported = isPushSupported();
  const requiresIosInstall = ios && !standalone;
  const permission: NotificationPermission | 'unsupported' =
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';

  const server = await fetchPushServerStatus();

  let subscribed = false;
  let endpoint: string | null = null;

  if (supported && secure) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          subscribed = true;
          endpoint = sub.endpoint;
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    platform,
    platformLabel: label,
    isIOS: ios,
    isStandalone: standalone,
    isSecureContext: secure,
    isSupported: supported,
    requiresIosInstall,
    permission,
    subscribed,
    endpoint,
    server
  };
}

async function getReadyServiceWorker(): Promise<ServiceWorkerRegistration> {
  let reg = await navigator.serviceWorker.getRegistration();
  if (!reg) {
    reg = await navigator.serviceWorker.register('/sw.js');
  }
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('Service Worker não respondeu. Recarregue o app e tente novamente.')), 8000)
  );
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

export async function subscribeToPush(cachedPublicKey?: string): Promise<{ endpoint: string }> {
  if (!isPushSupported()) {
    throw new Error('Este navegador não suporta notificações Web Push.');
  }

  if (isIOSDevice() && !isStandalonePwa()) {
    throw new Error('No iPhone/iPad, adicione o LP Agenda à Tela de Início primeiro e abra pelo ícone instalado.');
  }

  // Must run BEFORE any `await fetch(...)` so iOS Safari preserves the user gesture token
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      permission === 'denied'
        ? 'Notificações bloqueadas nas configurações do navegador/dispositivo.'
        : 'Permissão de notificação não concedida.'
    );
  }

  let publicKey = cachedPublicKey?.trim() || '';
  if (!publicKey) {
    const server = await fetchPushServerStatus();
    if (!server.reachable) {
      throw new Error('API Cloudflare Workers indisponível. Conecte o backend para ativar Web Push.');
    }
    if (!server.configured || !server.publicKey) {
      throw new Error('Chaves VAPID ainda não configuradas no Worker (VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY).');
    }
    publicKey = server.publicKey;
  }

  const registration = await getReadyServiceWorker();
  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    });
  }

  const json = subscription.toJSON();
  const { label } = detectPlatform();

  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: subscription.endpoint,
      keys: json.keys,
      platform: label,
      userAgent: navigator.userAgent,
      tzOffsetMinutes: -new Date().getTimezoneOffset()
    })
  });

  if (!res.ok) {
    throw new Error(`Falha ao salvar inscrição no servidor (HTTP ${res.status}).`);
  }

  return { endpoint: subscription.endpoint };
}

export async function unsubscribeFromPush(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;

  const endpoint = sub.endpoint;
  try {
    await fetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint })
    });
  } catch {
    // still unsubscribe locally even if offline
  }

  await sub.unsubscribe();
}

export async function sendTestPush(endpoint?: string | null): Promise<{
  sent: number;
  failed: number;
  total: number;
}> {
  const res = await fetch('/api/push/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(endpoint ? { endpoint } : {})
  });
  const data = (await res.json()) as { sent?: number; failed?: number; total?: number; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Falha ao enviar teste (HTTP ${res.status}).`);
  }
  return {
    sent: Number(data.sent || 0),
    failed: Number(data.failed || 0),
    total: Number(data.total || 0)
  };
}
