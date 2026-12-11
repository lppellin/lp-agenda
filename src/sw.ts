import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

interface SwExtendableEvent extends Event {
  waitUntil(f: Promise<unknown>): void;
}

interface SwPushMessageData {
  json(): unknown;
  text(): string;
}

interface SwPushEvent extends SwExtendableEvent {
  data: SwPushMessageData | null;
}

interface SwNotificationEvent extends SwExtendableEvent {
  notification: Notification;
  action: string;
}

interface SwWindowClient {
  url: string;
  focused: boolean;
  focus(): Promise<SwWindowClient>;
  navigate?(url: string): Promise<SwWindowClient | null>;
}

interface SwClients {
  matchAll(options?: { type?: 'window' | 'worker' | 'sharedworker' | 'all'; includeUncontrolled?: boolean }): Promise<SwWindowClient[]>;
  openWindow(url: string): Promise<SwWindowClient | null>;
}

interface SwGlobalScope {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
  location: Location;
  registration: ServiceWorkerRegistration;
  clients: SwClients;
  skipWaiting(): Promise<void>;
  addEventListener(type: 'push', listener: (event: SwPushEvent) => void): void;
  addEventListener(type: 'notificationclick', listener: (event: SwNotificationEvent) => void): void;
  addEventListener(type: 'install' | 'activate', listener: (event: SwExtendableEvent) => void): void;
}

declare global {
  interface Window {
    __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
  }
}

const sw = self as unknown as SwGlobalScope;

sw.skipWaiting();
clientsClaim();

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// SPA navigation fallback (excluding /api/*)
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    denylist: [/^\/api\//]
  })
);

interface PushPayload {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
  badgeCount?: number;
}

sw.addEventListener('push', (event: SwPushEvent) => {
  let payload: PushPayload = {
    title: 'Lembrete',
    body: '',
    url: '/'
  };

  if (event.data) {
    try {
      const parsed = event.data.json() as PushPayload;
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.title = text;
    }
  }

  const title = payload.title || 'Lembrete';
  const options: NotificationOptions = {
    ...(payload.body ? { body: payload.body } : {}),
    icon: payload.icon || '/icons/icon-192.png',
    badge: payload.badge || '/icons/icon-192.png',
    tag: payload.tag || 'lp-agenda-reminder',
    data: {
      url: payload.url || '/'
    }
  };

  const nav = (self as unknown as {
    navigator?: { setAppBadge?: (count?: number) => Promise<void> };
  }).navigator;

  const badgePromise =
    nav?.setAppBadge
      ? nav.setAppBadge(typeof payload.badgeCount === 'number' ? Math.max(1, payload.badgeCount) : 1).catch(() => {})
      : Promise.resolve();

  event.waitUntil(Promise.all([sw.registration.showNotification(title, options), badgePromise]));
});

sw.addEventListener('notificationclick', (event: SwNotificationEvent) => {
  event.notification.close();

  const rawUrl = (event.notification.data as { url?: string } | null)?.url || '/';
  const targetUrl = new URL(rawUrl, sw.location.origin).href;

  event.waitUntil(
    sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(sw.location.origin)) {
          if (client.navigate) {
            try {
              await client.navigate(targetUrl);
            } catch {
              // ignore navigation error and still focus
            }
          }
          return client.focus();
        }
      }
      return sw.clients.openWindow(targetUrl);
    })
  );
});
