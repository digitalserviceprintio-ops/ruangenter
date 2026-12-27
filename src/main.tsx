import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __reApplyUpdate?: () => Promise<void>;
  }
}

// Register service worker for PWA installability & automated update detection
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    window.__reApplyUpdate = async () => {
      await updateSW(true);
    };
    window.dispatchEvent(new CustomEvent('re:sw-update'));
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    window.setInterval(() => {
      if (!navigator.onLine) return;
      void registration.update().catch(() => {
        // Ignore transient network or proxy fetch errors during background update check
      });
    }, 60_000);
  },
  onRegisterError() {
    // Prevent unhandled rejection if ServiceWorker registration is unavailable in preview iframe
  },
});

if ('serviceWorker' in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.dispatchEvent(new CustomEvent('re:sw-updated'));
  });

  // In dev preview, clean up any stale dev-sw.js worker previously registered with mismatched module type
  if (import.meta.env.DEV) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        for (const reg of regs) {
          const scriptUrl =
            reg.active?.scriptURL ||
            reg.waiting?.scriptURL ||
            reg.installing?.scriptURL ||
            '';
          if (scriptUrl.includes('dev-sw.js')) {
            void reg.unregister().catch(() => undefined);
          }
        }
      })
      .catch(() => undefined);
  }
}

createRoot(document.getElementById('root')!).render(<App />);
