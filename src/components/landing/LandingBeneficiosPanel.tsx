"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { PhoneDeviceMockup } from "@/components/landing/PhoneDeviceMockup";
import { LaptopDeviceMockup } from "@/components/landing/LaptopDeviceMockup";
import { useLandingScroll } from "@/components/landing/HomeLandingHorizontalShell";
import { landingPanelHeadingClass, landingPanelLeadClass } from "@/components/landing/landing-panel-styles";
import { LANDING_BENEFICIOS_DEMO_VIDEO } from "@/lib/landing-demo-videos";
import { LANDING_BENEFICIOS_LEAD } from "@/lib/seo/landing-copy";
import { cn } from "@/lib/utils";

const BENEFICIOS_PANEL_INDEX = 1;
const MD_MEDIA = "(min-width: 768px)";

const DEMO_VIDEO_PROPS = {
  src: LANDING_BENEFICIOS_DEMO_VIDEO,
  className: "h-full w-full object-cover object-top",
  playsInline: true,
  muted: true,
  loop: true,
  controls: true,
  preload: "metadata" as const,
  "aria-label": "Vídeo demonstrativo da plataforma AI.Evolui",
};

function subscribeMd(cb: () => void) {
  const mq = window.matchMedia(MD_MEDIA);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getMdSnapshot() {
  return window.matchMedia(MD_MEDIA).matches;
}

function useIsMdUp() {
  return useSyncExternalStore(subscribeMd, getMdSnapshot, () => false);
}

function useBeneficiosDemoAutoplay() {
  const { activeIndex } = useLandingScroll();
  const videoRef = useRef<HTMLVideoElement>(null);
  const isPanelActive = activeIndex === BENEFICIOS_PANEL_INDEX;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (isPanelActive) {
      video.play().catch(() => {
        /* autoplay bloqueado até interação — controls disponíveis */
      });
    } else {
      video.pause();
    }
  }, [isPanelActive]);

  return videoRef;
}

export function LandingBeneficiosPanel() {
  const isMdUp = useIsMdUp();
  const videoRef = useBeneficiosDemoAutoplay();
  const demoVideo = <video ref={videoRef} {...DEMO_VIDEO_PROPS} />;

  return (
    <div className="container mx-auto flex max-w-5xl flex-col items-center">
      <h2 className={cn(landingPanelHeadingClass, "mb-1")}>Veja na prática</h2>
      <p className={cn(landingPanelLeadClass, "mb-4 max-w-sm md:mb-6 md:max-w-2xl")}>
        {LANDING_BENEFICIOS_LEAD}
      </p>

      {isMdUp ? (
        <LaptopDeviceMockup ariaLabel="Demonstração em vídeo da AI.Evolui no computador">
          {demoVideo}
        </LaptopDeviceMockup>
      ) : (
        <PhoneDeviceMockup ariaLabel="Demonstração em vídeo da AI.Evolui no celular">
          {demoVideo}
        </PhoneDeviceMockup>
      )}

      <p className="mt-4 max-w-md text-center text-xs text-muted-foreground md:mt-5 md:text-sm">
        {isMdUp
          ? "Clique no vídeo para pausar ou ativar o som"
          : "Toque no vídeo para pausar ou ativar o som"}
      </p>
    </div>
  );
}
