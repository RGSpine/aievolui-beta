"use client";

import { useSyncExternalStore } from "react";
import { PhoneDeviceMockup } from "@/components/landing/PhoneDeviceMockup";
import { LaptopDeviceMockup } from "@/components/landing/LaptopDeviceMockup";
import { LandingDeviceDemoPlaceholder } from "@/components/landing/LandingDeviceDemoPlaceholder";
import {
  landingBeneficiosPanelLayoutClass,
  landingBeneficiosPanelLeadClass,
  landingBeneficiosPanelHeadingClass,
} from "@/components/landing/landing-panel-styles";
import { LANDING_BENEFICIOS_LEAD } from "@/lib/seo/landing-copy";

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
      <p className={landingBeneficiosPanelLeadClass}>{LANDING_BENEFICIOS_LEAD}</p>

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

      <p className="mt-3 text-center text-xs text-muted-foreground md:mt-4 md:text-sm">
        Estamos preparando uma demonstração em vídeo da plataforma.
      </p>
    </div>
  );
}
