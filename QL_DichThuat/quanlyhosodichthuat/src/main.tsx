import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { initPWAInstallListeners } from './hooks/usePWAInstall.ts';
import App from './App.tsx';
import './index.css';

// Register PWA install listeners before React renders so early events aren't missed.
initPWAInstallListeners();

if ('serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Ignore SW registration errors in restricted iframes
    });
  } else {
    registerSW({ immediate: true });
  }
}

createRoot(document.getElementById('root')!).render(<App />);
