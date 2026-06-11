"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  detectPwaInstallPlatform,
  dismissInstallBanner,
  isAndroidDevice,
  isInstallBannerDismissed,
  isIOSDevice,
  isPwaStandalone,
  type PwaInstallPlatform,
} from "@/lib/pwa-install";
import { PwaInstallBanner } from "@/components/pwa/PwaInstallBanner";

type PwaInstallContextValue = {
  visible: boolean;
  platform: PwaInstallPlatform;
  canNativePrompt: boolean;
  iosGuideOpen: boolean;
  installing: boolean;
  install: () => Promise<void>;
  dismiss: () => void;
  closeIosGuide: () => void;
};

const PwaInstallContext = createContext<PwaInstallContextValue | null>(null);

export function usePwaInstall(): PwaInstallContextValue | null {
  return useContext(PwaInstallContext);
}

export function PwaInstallProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [platform, setPlatform] = useState<PwaInstallPlatform>("unknown");

  useEffect(() => {
    setPlatform(detectPwaInstallPlatform());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (isPwaStandalone() || isInstallBannerDismissed()) return;

    const onBeforeInstall = (event: BeforeInstallPromptEvent) => {
      event.preventDefault();
      setDeferredPrompt(event);
      setVisible(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    if (isPwaStandalone() || isInstallBannerDismissed()) return;
    if (deferredPrompt) return;

    // iOS não dispara beforeinstallprompt — oferecer banner após breve delay.
    if (isIOSDevice()) {
      const timer = window.setTimeout(() => setVisible(true), 1200);
      return () => window.clearTimeout(timer);
    }

    // Android sem evento ainda: tentar mostrar após SW + critérios PWA (Chrome pode demorar).
    if (isAndroidDevice()) {
      const timer = window.setTimeout(() => {
        if (!isPwaStandalone() && !isInstallBannerDismissed()) {
          setVisible(true);
        }
      }, 2500);
      return () => window.clearTimeout(timer);
    }
  }, [ready, deferredPrompt]);

  useEffect(() => {
    const onInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
      setIosGuideOpen(false);
    };
    window.addEventListener("appinstalled", onInstalled);
    return () => window.removeEventListener("appinstalled", onInstalled);
  }, []);

  const dismiss = useCallback(() => {
    dismissInstallBanner();
    setVisible(false);
    setIosGuideOpen(false);
  }, []);

  const closeIosGuide = useCallback(() => {
    setIosGuideOpen(false);
  }, []);

  const install = useCallback(async () => {
    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setVisible(false);
        }
        setDeferredPrompt(null);
      } catch {
        /* prompt cancelado ou indisponível */
      } finally {
        setInstalling(false);
      }
      return;
    }

    if (isIOSDevice()) {
      setIosGuideOpen(true);
      return;
    }

    window.location.assign("/como-baixar-app");
  }, [deferredPrompt]);

  const value = useMemo<PwaInstallContextValue>(
    () => ({
      visible,
      platform,
      canNativePrompt: Boolean(deferredPrompt),
      iosGuideOpen,
      installing,
      install,
      dismiss,
      closeIosGuide,
    }),
    [
      visible,
      platform,
      deferredPrompt,
      iosGuideOpen,
      installing,
      install,
      dismiss,
      closeIosGuide,
    ],
  );

  return (
    <PwaInstallContext.Provider value={value}>
      {children}
      <PwaInstallBanner />
    </PwaInstallContext.Provider>
  );
}
