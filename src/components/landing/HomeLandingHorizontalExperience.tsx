"use client";

/** Baseline versionado: `baseline-original/HomeLandingContent.tsx` — palavra-chave: **retorno ao estado original**. */

import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  CheckCircle2,
  Shield,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TrackedCtaLink } from "@/components/analytics/TrackedCtaLink";
import { professionOptions } from "@/lib/profession-options";
import { LANDING_FAQ } from "@/lib/seo/faq";
import { cn } from "@/lib/utils";
import {
  HomeLandingHorizontalShell,
  useLandingScroll,
} from "@/components/landing/HomeLandingHorizontalShell";
import { LandingHorizontalSlide } from "@/components/landing/LandingHorizontalSlide";
import {
  HOME_LANDING_NAV_PANELS,
  HOME_LANDING_PANELS,
} from "@/components/landing/home-landing-panels";
import { LandingBeneficiosPanel } from "@/components/landing/LandingBeneficiosPanel";
import { LandingComoFuncionaPanel } from "@/components/landing/LandingComoFuncionaPanel";
import {
  landingPanelHeadingClass,
  landingPanelLeadClass,
  landingPanelTallDesktopInnerClass,
  landingFaqPanelLayoutClass,
  landingFaqPanelHeadingClass,
  landingFaqPanelListClass,
  landingPanelAntesDepoisCardShellClass,
  landingAntesDepoisCardContentClass,
  landingPanelAntesCardLabelClass,
  landingPanelAntesCardMutedTextClass,
  landingPanelDepoisCardAccentLabelClass,
  landingPanelDepoisCardAccentListTextClass,
  landingHeaderNavLinkClass,
  landingAntesPanelLayoutClass,
  landingAntesPanelLeadClass,
  landingAntesLeadCardClass,
  landingPhotoSurfaceClass,
  landingPhotoTypeClass,
  landingFaqItemShellClass,
  landingFaqQuestionClass,
  landingFaqChevronClass,
  landingFaqAnswerClass,
} from "@/components/landing/landing-panel-styles";

function PanelNavButton({
  panelId,
  children,
  className,
}: {
  panelId: string;
  children: ReactNode;
  className?: string;
}) {
  const { scrollToPanelId } = useLandingScroll();

  return (
    <button
      type="button"
      className={cn(landingHeaderNavLinkClass, className)}
      onClick={() => scrollToPanelId(panelId)}
    >
      {children}
    </button>
  );
}

function LandingHeader() {
  return (
    <>
      <header className="w-full px-4 py-2.5 safe-area-pt">
        <div className="container mx-auto flex max-w-6xl items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex min-w-0 shrink-0 flex-col items-center gap-2"
          >
            <Image
              src="/logo-light.png"
              alt=""
              width={258}
              height={168}
              className="block h-8 w-auto shrink-0 object-contain object-left brightness-50 contrast-125 drop-shadow-[0_6px_14px_rgba(12,18,34,0.5)] dark:hidden md:h-10"
              unoptimized
              priority
            />
            <Image
              src="/logo-dark.png"
              alt=""
              width={264}
              height={183}
              className="hidden h-8 w-auto shrink-0 object-contain object-left drop-shadow-[0_6px_14px_rgba(12,18,34,0.5)] dark:block md:h-10"
              unoptimized
              priority
            />
            <span className={cn("truncate text-center text-xl font-bold leading-none text-white md:text-2xl", landingPhotoTypeClass)}>
              AI Evolui
            </span>
          </Link>
          <nav className="hidden" aria-hidden>
            {HOME_LANDING_NAV_PANELS.map((panel) => (
              <PanelNavButton key={panel.id} panelId={panel.id}>
                {panel.label}
              </PanelNavButton>
            ))}
          </nav>
        </div>
      </header>
    </>
  );
}

function LandingSlide({
  panelId,
  children,
  surfaceClassName,
  innerClassName,
  disableMotion,
}: {
  panelId: string;
  children: ReactNode;
  surfaceClassName?: string;
  innerClassName?: string;
  disableMotion?: boolean;
}) {
  const { activeIndex } = useLandingScroll();
  const panelIndex = HOME_LANDING_PANELS.findIndex((p) => p.id === panelId);

  return (
    <LandingHorizontalSlide
      id={panelId}
      isActive={activeIndex === panelIndex}
      surfaceClassName={surfaceClassName}
      innerClassName={innerClassName}
      disableMotion={disableMotion}
    >
      {children}
    </LandingHorizontalSlide>
  );
}

type ExperienceProps = {
  hero: ReactNode;
};

export function HomeLandingHorizontalExperience({ hero }: ExperienceProps) {
  return (
    <HomeLandingHorizontalShell header={<LandingHeader />}>
      <LandingSlide
        panelId="inicio"
        surfaceClassName="bg-gradient-to-b from-muted via-primary/10 to-background dark:from-background dark:via-primary/20 dark:to-background"
        innerClassName="!h-full !overflow-hidden !pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] [&_.landing-panel-content]:flex [&_.landing-panel-content]:h-full [&_.landing-panel-content]:min-h-0 [&_.landing-panel-content]:flex-1 [&_.landing-panel-content]:flex-col"
        disableMotion
      >
        {hero}
      </LandingSlide>

      <LandingSlide
        panelId="beneficios"
        surfaceClassName="border-y border-border bg-card"
        innerClassName={landingPanelTallDesktopInnerClass}
      >
        <LandingBeneficiosPanel />
      </LandingSlide>

      <LandingSlide
        panelId="como-funciona"
        surfaceClassName="bg-muted dark:bg-background"
      >
        <LandingComoFuncionaPanel />
      </LandingSlide>

      <LandingSlide panelId="antes" surfaceClassName="bg-muted dark:bg-background">
        <div className={landingAntesPanelLayoutClass}>
          <div className={landingAntesLeadCardClass}>
            <p className={landingAntesPanelLeadClass}>
              A ideia não é substituir o profissional — é automatizar o que cansa e liberar tempo para
              o cuidado.
            </p>
          </div>
          <Card
            className={cn(
              "gap-0 border py-4 transition-all hover:border-primary hover:shadow-[var(--shadow-elevation-2)] mt-[22vh] md:mt-0 md:py-8",
              landingPanelAntesDepoisCardShellClass,
            )}
          >
            <CardContent className={landingAntesDepoisCardContentClass}>
              <p className={cn("mb-3 md:mb-5", landingPanelAntesCardLabelClass)}>Antes</p>
              <ul className="space-y-3 md:space-y-5">
                {[
                  "Processos clínicos fragmentados em planilhas e anotações soltas",
                  "Retrabalho administrativo entre consultas",
                  "Risco de perder informação importante no corre do dia",
                ].map((line) => (
                  <li key={line} className={cn("flex items-start gap-2", landingPanelAntesCardMutedTextClass)}>
                    <span className="shrink-0 text-white/80 dark:text-[#94a3b8]">—</span>
                    {line}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </LandingSlide>

      <LandingSlide panelId="depois" surfaceClassName="bg-muted dark:bg-background">
        <div className={landingAntesPanelLayoutClass}>
          <div className={landingAntesLeadCardClass}>
            <p className={landingAntesPanelLeadClass}>
              A ideia não é substituir o profissional — é automatizar o que cansa e liberar tempo para
              o cuidado.
            </p>
          </div>
          <Card
            className={cn(
              "gap-0 border py-4 transition-all hover:border-primary hover:shadow-[var(--shadow-elevation-2)] mt-[22vh] md:mt-0 md:py-8",
              landingPanelAntesDepoisCardShellClass,
            )}
          >
            <CardContent className={landingAntesDepoisCardContentClass}>
              <p className={cn("mb-3 md:mb-5", landingPanelDepoisCardAccentLabelClass)}>
                Com a AI.Evolui
              </p>
                <ul className="space-y-3 md:space-y-5">
                  {[
                    "Fluxos conectados: evolução, pacientes, agenda e financeiro",
                    "Você revisa, ajusta e segue o atendimento",
                    "Histórico clínico organizado no ritmo do consultório",
                  ].map((line) => (
                    <li key={line} className={cn("flex items-start gap-2", landingPanelDepoisCardAccentListTextClass)}>
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-white dark:text-[#2563eb] md:h-6 md:w-6" />
                      {line}
                    </li>
                  ))}
                </ul>
            </CardContent>
          </Card>
        </div>
      </LandingSlide>

      <LandingSlide panelId="para-quem" surfaceClassName="bg-muted dark:bg-background">
        <div className="container mx-auto max-w-lg">
          <h2 className={cn(landingPanelHeadingClass, "mb-5 mt-[1cm]")}>
            Para quem é o AI.Evolui
          </h2>
          <div
            className="grid grid-cols-2 gap-2.5"
            role="list"
            aria-label="Profissões atendidas pela plataforma"
          >
            {professionOptions.map((option) => (
              <div
                key={option.value}
                role="listitem"
                className={cn(
                  "flex min-h-[4.25rem] flex-col justify-center rounded-xl border border-border bg-card p-2.5 text-left sm:min-h-[4.75rem] sm:p-3",
                  landingPhotoSurfaceClass,
                )}
              >
                <span className="text-sm font-bold leading-snug text-foreground">{option.label}</span>
                <span className="mt-1.5 text-xs text-muted-foreground">{option.council}</span>
              </div>
            ))}
          </div>
        </div>
      </LandingSlide>

      <LandingSlide
        panelId="seguranca"
        surfaceClassName="border-y border-border bg-muted dark:bg-background"
      >
        <div className="container mx-auto max-w-lg">
          <Card
            className={cn(
              "gap-0 border py-5 mt-[1cm]",
              landingPanelAntesDepoisCardShellClass,
            )}
          >
            <CardContent className="px-5">
              <div className="mb-3 flex justify-center md:mb-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-white md:h-14 md:w-14 dark:bg-[#2563eb]/15 dark:text-[#2563eb]">
                  <Shield className="h-6 w-6 md:h-7 md:w-7" />
                </div>
              </div>
              <h2
                className={cn(
                  landingPanelHeadingClass,
                  "text-balance text-white dark:text-[#0f172a]",
                )}
              >
                Segurança e responsabilidade com dados
              </h2>
              <p
                className={cn(
                  landingPanelLeadClass,
                  "mb-5 text-white [text-shadow:none] dark:text-[#2563eb] dark:[text-shadow:0_1px_0_rgb(255_255_255/0.92),0_2px_10px_rgb(29_111_184/0.22),0_1px_2px_rgb(29_111_184/0.35)] md:mb-6",
                )}
              >
                Dados de saúde exigem cuidado. A AI.Evolui é construída com princípios de privacidade e
                governança desde o desenho do produto.
              </p>
              <ul className="space-y-3 text-sm leading-snug text-white dark:text-[#0f172a]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-white dark:text-[#2563eb]" />
                  <span>Conformidade com a LGPD como referência no tratamento de dados pessoais e sensíveis</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-white dark:text-[#2563eb]" />
                  <span>Acesso autenticado às áreas do sistema que contêm informação clínica</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-white dark:text-[#2563eb]" />
                  <span>Boas práticas de validação e camadas de servidor para operações sensíveis</span>
                </li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </LandingSlide>

      <LandingSlide
        panelId="faq"
        surfaceClassName="bg-card"
        innerClassName={landingPanelTallDesktopInnerClass}
      >
        <div className={landingFaqPanelLayoutClass}>
          <h2 className={landingFaqPanelHeadingClass}>Dúvidas frequentes</h2>
          <div className={landingFaqPanelListClass}>
            {LANDING_FAQ.map((item) => (
              <details key={item.q} className={landingFaqItemShellClass}>
                <summary className={landingFaqQuestionClass}>
                  <span className="flex items-center justify-between gap-2">
                    {item.q}
                    <span className={landingFaqChevronClass} aria-hidden>
                      ▼
                    </span>
                  </span>
                </summary>
                <p className={landingFaqAnswerClass}>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </LandingSlide>

      <LandingSlide
        panelId="cta"
        surfaceClassName="bg-gradient-to-b from-primary/15 to-background dark:from-primary/25 dark:to-background"
        innerClassName="max-md:[&_.landing-panel-content]:flex max-md:[&_.landing-panel-content]:min-h-0 max-md:[&_.landing-panel-content]:flex-col"
      >
        <div className="container mx-auto flex max-w-lg flex-col text-center mb-[2cm]">
          <div className="flex flex-col items-center gap-4">
            <Card
              className={cn(
                "w-full gap-0 border py-5 mt-[1cm]",
                landingPanelAntesDepoisCardShellClass,
              )}
            >
              <CardContent className="px-5">
                <h2
                  className={cn(
                    landingPanelHeadingClass,
                    "text-balance text-white dark:text-[#0f172a]",
                  )}
                >
                  Experimente na prática por 14 dias
                </h2>
                <p
                  className={cn(
                    landingPanelLeadClass,
                    "mb-0 text-white [text-shadow:none] dark:text-[#2563eb] dark:[text-shadow:0_1px_0_rgb(255_255_255/0.92),0_2px_10px_rgb(29_111_184/0.22),0_1px_2px_rgb(29_111_184/0.35)]",
                  )}
                >
                  Entre, teste o fluxo completo por 14 dias e veja como a plataforma se adapta ao seu
                  jeito de atender.
                </p>
              </CardContent>
            </Card>
            <div className="flex w-full flex-col items-center gap-3">
              <TrackedCtaLink href="/register" placement="footer_trial" className="w-full">
                <Button
                  size="lg"
                  className={cn(
                    "w-full bg-primary px-6 py-5 text-base font-semibold hover:bg-primary/90",
                    landingPhotoSurfaceClass,
                  )}
                >
                  Começar teste grátis por 14 dias
                </Button>
              </TrackedCtaLink>
              <TrackedCtaLink href="/login" placement="footer_login" className="w-full">
                <Button
                  size="lg"
                  variant="outline"
                  className={cn(
                    "w-full border-border bg-card px-6 py-5 text-base",
                    landingPhotoSurfaceClass,
                  )}
                >
                  Fazer login
                </Button>
              </TrackedCtaLink>
            </div>
          </div>
          <footer className={cn("mt-8 border-t border-white/40 pt-6 text-center text-sm text-white md:mt-12 md:pt-8", landingPhotoTypeClass)}>
            <p>© {new Date().getFullYear()} AI.Evolui. Todos os direitos reservados.</p>
            <p className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
              <Link
                href="/terms"
                className="underline-offset-2 hover:text-foreground hover:underline"
              >
                Termos de Uso
              </Link>
              <Link
                href="/privacidade"
                className="underline-offset-2 hover:text-foreground hover:underline"
              >
                Política de Privacidade
              </Link>
            </p>
          </footer>
        </div>
      </LandingSlide>
    </HomeLandingHorizontalShell>
  );
}