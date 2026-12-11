/// <reference types="vite-plugin-pwa/client" />
import { registerSW } from 'virtual:pwa-register';

const UPDATE_CHECK_INTERVAL_MS = 10 * 60 * 1000;
const MIN_CHECK_GAP_MS = 10_000;

/**
 * Registers the PWA service worker with immediate update checks and
 * reloads the page automatically when a new version activates.
 */
export function setupServiceWorkerUpdates(): void {
  if (!('serviceWorker' in navigator)) return;

  let lastCheckAt = Date.now();

  registerSW({
    immediate: true,
    onRegisteredSW(swUrl, registration) {
      if (!registration) return;

      const checkForUpdate = () => {
        if (navigator.onLine === false) return;
        const now = Date.now();
        if (now - lastCheckAt < MIN_CHECK_GAP_MS) return;
        lastCheckAt = now;

        void fetch(swUrl, {
          cache: 'no-store',
          headers: {
            cache: 'no-store',
            'cache-control': 'no-cache'
          }
        })
          .then((resp) => {
            if (resp.status === 200) {
              return registration.update();
            }
          })
          .catch(() => {
            // Ignore transient offline or network errors.
          });
      };

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkForUpdate();
        }
      });

      window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          checkForUpdate();
        }
      }, UPDATE_CHECK_INTERVAL_MS);
    }
  });
}
