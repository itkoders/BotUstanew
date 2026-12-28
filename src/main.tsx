import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { initHouseTheme } from './lib/houseTheme.ts';
import './index.css';

initHouseTheme();

// Telegram's WebView should always load the current app bundle from the server.
// A stale PWA worker can keep an old JS bundle alive after deployment and leave
// the Mini App on its splash/loading screen. Keep PWA caching for normal browsers.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const params = new URLSearchParams(window.location.search);
  const telegramWebView =
    Boolean(window.Telegram?.WebApp?.initData) ||
    params.has('tgWebAppData') ||
    /TelegramWebview/i.test(navigator.userAgent);

  if (telegramWebView) {
    void navigator.serviceWorker.getRegistrations()
      .then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
      .catch((error) => console.warn('BotUsta: Telegram WebView service worker cleanup failed.', error));
  } else {
    registerSW({ immediate: true });
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('BotUsta root element (#root) was not found.');
}

createRoot(rootElement).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
