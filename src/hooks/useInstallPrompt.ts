import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mqStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const nav = navigator as Navigator & { standalone?: boolean };
  return Boolean(mqStandalone || nav.standalone);
}

function detectIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
  const isOtherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return isIos && !isOtherBrowser;
}

export interface InstallPromptState {
  canPromptInstall: boolean;
  isStandalone: boolean;
  isIosSafari: boolean;
  swReady: boolean;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
}

export function useInstallPrompt(): InstallPromptState {
  const [deferredEvent, setDeferredEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => detectStandalone());
  const [swReady, setSwReady] = useState<boolean>(false);
  const isIosSafari = detectIosSafari();

  useEffect(() => {
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredEvent(event as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredEvent(null);
      setIsStandalone(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    let active = true;

    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (active && reg?.active) {
          setSwReady(true);
        }
      })
      .catch(() => {
        // Ignore registration check errors
      });

    navigator.serviceWorker.ready
      .then(() => {
        if (active) setSwReady(true);
      })
      .catch(() => {
        // Ignore
      });

    return () => {
      active = false;
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredEvent) return 'unavailable';
    await deferredEvent.prompt();
    const choice = await deferredEvent.userChoice;
    setDeferredEvent(null);
    return choice.outcome;
  }, [deferredEvent]);

  return {
    canPromptInstall: Boolean(deferredEvent) && !isStandalone,
    isStandalone,
    isIosSafari,
    swReady,
    promptInstall,
  };
}
