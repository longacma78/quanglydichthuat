import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallPhase =
  | 'idle'
  | 'prompting'
  | 'installing'
  | 'pending_check'
  | 'installed'
  | 'dismissed';

interface GlobalPWAState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  installPhase: InstallPhase;
}

const listeners = new Set<() => void>();
let initialized = false;
let pendingTimer: ReturnType<typeof setTimeout> | null = null;

const state: GlobalPWAState = {
  deferredPrompt: null,
  isInstalled: false,
  installPhase: 'idle',
};

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

// Capture beforeinstallprompt and appinstalled ONCE at module level so navigating
// or opening mobile menu / sidebar buttons never loses the single browser event.
export function initPWAInstallListeners(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if (detectStandalone()) {
    state.isInstalled = true;
    state.installPhase = 'installed';
  }

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    state.deferredPrompt = e as BeforeInstallPromptEvent;
    if (state.installPhase === 'dismissed') {
      state.installPhase = 'idle';
    }
    emit();
  });

  window.addEventListener('appinstalled', () => {
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    state.isInstalled = true;
    state.installPhase = 'installed';
    state.deferredPrompt = null;
    emit();
  });
}

// Attach immediately when imported so events firing before React mounts are preserved.
initPWAInstallListeners();

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState(false);

  useEffect(() => {
    initPWAInstallListeners();
    const onChange = () => setTick((n) => n + 1);
    listeners.add(onChange);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));
    setIsInAppBrowser(/(zalo|fban|fbav|messenger|instagram|tiktok|line|micromessenger)/i.test(ua));

    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }

    if (detectStandalone() && !state.isInstalled) {
      state.isInstalled = true;
      state.installPhase = 'installed';
      emit();
    }

    return () => {
      listeners.delete(onChange);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!state.deferredPrompt) return 'unavailable';
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    state.installPhase = 'prompting';
    emit();

    const promptEvent = state.deferredPrompt;
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        state.installPhase = 'installing';
        state.deferredPrompt = null;
        emit();
        pendingTimer = setTimeout(() => {
          if (state.installPhase === 'installing') {
            state.installPhase = 'pending_check';
            emit();
          }
        }, 6000);
        return 'accepted';
      }
      state.installPhase = 'dismissed';
      emit();
      return 'dismissed';
    } catch {
      state.installPhase = 'idle';
      emit();
      return 'dismissed';
    }
  };

  return {
    isInstallable: Boolean(state.deferredPrompt),
    isInstalled: state.isInstalled,
    installPhase: state.installPhase,
    isIOS,
    isAndroid,
    isInIframe,
    isInAppBrowser,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
