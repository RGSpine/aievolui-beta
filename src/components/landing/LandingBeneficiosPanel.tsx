"use client";

import { useSyncExternalStore } from "react";
import { PhoneDeviceMockup } from "@/components/landing/PhoneDeviceMockup";
import { LaptopDeviceMockup } from "@/components/landing/LaptopDeviceMockup";
import { LandingDeviceDemoPlaceholder } from "@/components/landing/LandingDeviceDemoPlaceholder";
import { cn } from "@/lib/utils";
import {
  landingBeneficiosPanelLayoutClass,
  landingBeneficiosPanelHeadingClass,
  landingPhotoTypeClass,
} from "@/components/landing/landing-panel-styles";

const MD_MEDIA = "(min-width: 768px)";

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

export function LandingBeneficiosPanel() {
  const isMdUp = useIsMdUp();

  return (
    <div className={landingBeneficiosPanelLayoutClass}>
      <h2 className={landingBeneficiosPanelHeadingClass}>Veja na prática</h2>

      {isMdUp ? (
        <LaptopDeviceMockup
          className="w-[min(72vw,34rem)]"
          ariaLabel="Demonstração da AI.Evolui no computador — vídeo em breve"
        >
          <LandingDeviceDemoPlaceholder />
        </LaptopDeviceMockup>
      ) : (
        <PhoneDeviceMockup ariaLabel="Demonstração da AI.Evolui no celular — vídeo em breve">
          <LandingDeviceDemoPlaceholder />
        </PhoneDeviceMockup>
      )}

      <p className={cn("mt-3 text-center text-xs text-white md:mt-4 md:text-sm", landingPhotoTypeClass)}>
        Estamos preparando uma demonstração em vídeo da plataforma.
      </p>
    </div>
  );
}
