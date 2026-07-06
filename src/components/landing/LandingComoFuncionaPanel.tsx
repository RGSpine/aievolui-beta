"use client";

import type { LucideIcon } from "lucide-react";
import { Brain, FileText, Mic } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { LandingScrollReveal } from "@/components/landing/LandingScrollReveal";
import {
  landingPanelCardLightInDarkShellClass,
  landingPanelCardLightInDarkTextClass,
  landingPanelCardLightInDarkTitleClass,
  landingPanelHeadingClass,
  landingPanelLeadClass,
} from "@/components/landing/landing-panel-styles";
import { cn } from "@/lib/utils";

const STEPS: ReadonlyArray<{
  icon: LucideIcon;
  title: string;
  text: string;
}> = [
  {
    icon: Mic,
    title: "1. Capture",
    text: "Registre o atendimento — áudio, texto ou anexos — com fluxo guiado no app.",
  },
  {
    icon: Brain,
    title: "2. A plataforma organiza",
    text: "IA e automações estruturam evoluções, agenda e documentos para você validar.",
  },
  {
    icon: FileText,
    title: "3. Pronto para seguir",
    text: "Histórico clínico alinhado ao consultório — você mantém o controle final.",
  },
];

export function LandingComoFuncionaPanel() {
  return (
    <div className="container mx-auto max-w-6xl">
      <h2 className={landingPanelHeadingClass}>Simples assim</h2>
      <p className={landingPanelLeadClass}>
        Três passos para manter o processo clínico organizado e pronto para revisão.
      </p>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-6">
        {STEPS.map(({ icon: Icon, title, text }) => (
          <LandingScrollReveal key={title}>
            <Card
              className={cn(
                "border-border bg-card transition-all hover:border-primary hover:shadow-[var(--shadow-elevation-2)]",
                landingPanelCardLightInDarkShellClass,
              )}
            >
              <CardContent className="pt-5 text-center md:pt-6">
                <div className="mb-3 flex justify-center md:mb-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/20 md:h-16 md:w-16">
                    <Icon className="h-6 w-6 text-primary md:h-8 md:w-8" />
                  </div>
                </div>
                <h3 className={landingPanelCardLightInDarkTitleClass}>{title}</h3>
                <p className={landingPanelCardLightInDarkTextClass}>{text}</p>
              </CardContent>
            </Card>
          </LandingScrollReveal>
        ))}
      </div>
    </div>
  );
}
