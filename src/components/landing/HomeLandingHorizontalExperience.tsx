"use client";

/** Baseline versionado: `baseline-original/HomeLandingContent.tsx` — palavra-chave: **retorno ao estado original**. */

import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Brain,
  CheckCircle2,
  FileText,
  Mic,
  Shield,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
import {
  landingPanelHeadingClass,
  landingPanelLeadClass,
  landingPanelCardLightInDarkShellClass,
  landingPanelAntesDepoisCardShellClass,
  landingPanelCardLightInDarkTitleClass,
  landingPanelCardLightInDarkTextClass,
  landingPanelAntesCardLabelClass,
  landingPanelAntesCardMutedTextClass,
  landingPanelDepoisCardAccentLabelClass,
  landingPanelDepoisCardAccentListTextClass,
  landingPanelCardBelowHeadingLayoutClass,
  landingHeaderNavLinkClass,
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
    <header className="w-full border-b border-border/80 bg-background/90 px-4 py-2.5 backdrop-blur-md safe-area-pt dark:border-border/80 dark:bg-background/90 md:px-8 md:py-3">
      <div className="container mx-auto flex max-w-6xl items-center justify-between gap-3 pr-12 md:pr-20">
        <Link href="/" className="inline-flex min-w-0 shrink-0 items-center gap-2.5">
          <Image
            src="/logo-light.png"
            alt=""
            width={258}
            height={168}
            className="block h-8 w-auto shrink-0 object-contain object-left dark:hidden"
            unoptimized
            priority
          />
          <Image
            src="/logo-dark.png"
            alt=""
            width={264}
            height={183}
            className="hidden h-8 w-auto shrink-0 object-contain object-left dark:block"
            unoptimized
            priority
          />
          <span className="truncate text-xl font-bold leading-none text-foreground md:text-2xl">
            AI.Evolui
          </span>
        </Link>
        <nav className="hidden flex-wrap items-center justify-end gap-5 text-sm font-medium md:flex">
          {HOME_LANDING_NAV_PANELS.map((panel) => (
            <PanelNavButton key={panel.id} panelId={panel.id}>
              {panel.label}
            </PanelNavButton>
          ))}
        </nav>
      </div>
    </header>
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
        disableMotion
      >
        {hero}
      </LandingSlide>

      <LandingSlide
        panelId="beneficios"
        surfaceClassName="border-y border-border bg-card"
      >
        <LandingBeneficiosPanel />
      </LandingSlide>

      <LandingSlide
        panelId="como-funciona"
        surfaceClassName="bg-muted dark:bg-background"
      >
        <div className="container mx-auto max-w-6xl">
          <h2 className={landingPanelHeadingClass}>Simples assim</h2>
          <p className={landingPanelLeadClass}>
            Três passos para manter o processo clínico organizado e pronto para revisão.
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-6">
            {(
              [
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
              ] as const
            ).map(({ icon: Icon, title, text }) => (
              <Card
                key={title}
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
            ))}
          </div>
        </div>
      </LandingSlide>

      <LandingSlide panelId="antes" surfaceClassName="bg-muted dark:bg-background">
        <div className="container mx-auto max-w-lg md:max-w-xl">
          <h2 className={landingPanelHeadingClass}>Do improviso ao padrão clínico</h2>
          <p className={landingPanelLeadClass}>
            A ideia não é substituir o profissional — é automatizar o que cansa e liberar tempo para
            o cuidado.
          </p>
          <Card
            className={cn(
              "border transition-all hover:border-primary hover:shadow-[var(--shadow-elevation-2)]",
              landingPanelAntesDepoisCardShellClass,
            )}
          >
            <CardContent className="pt-6">
              <p className={cn("mb-4", landingPanelAntesCardLabelClass)}>Antes</p>
              <ul className="space-y-3">
                {[
                  "Processos clínicos fragmentados em planilhas e anotações soltas",
                  "Retrabalho administrativo entre consultas",
                  "Risco de perder informação importante no corre do dia",
                ].map((line) => (
                  <li key={line} className={cn("flex gap-2", landingPanelAntesCardMutedTextClass)}>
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
        <div
          className={cn(
            "container mx-auto max-w-lg md:max-w-xl",
            landingPanelCardBelowHeadingLayoutClass,
          )}
        >
          <h2 className={landingPanelHeadingClass}>Do improviso ao padrão clínico</h2>
          <p className={landingPanelLeadClass}>
            A ideia não é substituir o profissional — é automatizar o que cansa e liberar tempo para
            o cuidado.
          </p>
          <div className="flex flex-1 flex-col justify-center max-md:py-2 md:flex-none">
            <Card
              className={cn(
                "border transition-all hover:border-primary hover:shadow-[var(--shadow-elevation-2)]",
                landingPanelAntesDepoisCardShellClass,
              )}
            >
              <CardContent className="pt-6">
                <p className={cn("mb-4", landingPanelDepoisCardAccentLabelClass)}>
                  Com a AI.Evolui
                </p>
                <ul className="space-y-3">
                  {[
                    "Fluxos conectados: evolução, pacientes, agenda e financeiro",
                    "Você revisa, ajusta e segue o atendimento",
                    "Histórico clínico organizado no ritmo do consultório",
                  ].map((line) => (
                    <li key={line} className={cn("flex gap-2", landingPanelDepoisCardAccentListTextClass)}>
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-white dark:text-[#2563eb]" />
                      {line}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </LandingSlide>

      <LandingSlide panelId="para-quem" surfaceClassName="bg-muted dark:bg-background">
        <div className="container mx-auto max-w-6xl">
          <h2 className={landingPanelHeadingClass}>Para quem é o AI.Evolui</h2>
          <p className={landingPanelLeadClass}>
            Profissionais e equipes que querem automatizar o processo clínico sem perder qualidade
            nem ritmo.
          </p>
          <div
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3"
            role="list"
            aria-label="Profissões atendidas pela plataforma"
          >
            {professionOptions.map((option) => (
              <div
                key={option.value}
                role="listitem"
                className="flex min-h-[4.25rem] flex-col justify-center rounded-xl border border-border bg-card p-2.5 text-left shadow-sm sm:min-h-[4.75rem] sm:p-3"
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
        <div className="container mx-auto max-w-4xl">
          <div className="mb-4 flex justify-center md:mb-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary md:h-14 md:w-14">
              <Shield className="h-6 w-6 md:h-7 md:w-7" />
            </div>
          </div>
          <h2 className={landingPanelHeadingClass}>Segurança e responsabilidade com dados</h2>
          <p className={cn(landingPanelLeadClass, "mb-6 md:mb-8")}>
            Dados de saúde exigem cuidado. A AI.Evolui é construída com princípios de privacidade e
            governança desde o desenho do produto.
          </p>
          <ul className="mx-auto max-w-2xl space-y-3 text-foreground/90">
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              Conformidade com a LGPD como referência no tratamento de dados pessoais e sensíveis
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              Acesso autenticado às áreas do sistema que contêm informação clínica
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              Boas práticas de validação e camadas de servidor para operações sensíveis
            </li>
          </ul>
        </div>
      </LandingSlide>

      <LandingSlide panelId="faq" surfaceClassName="bg-card">
        <div className="container mx-auto max-w-3xl">
          <h2 className={cn(landingPanelHeadingClass, "mb-5 md:mb-8")}>Dúvidas frequentes</h2>
          <div className="space-y-2">
            {LANDING_FAQ.map((item) => (
              <details
                key={item.q}
                className="group rounded-xl border border-border bg-muted px-4 py-3 dark:bg-background"
              >
                <summary className="cursor-pointer list-none font-semibold text-foreground outline-none marker:content-none [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-2">
                    {item.q}
                    <span className="text-muted-foreground transition group-open:rotate-180">▼</span>
                  </span>
                </summary>
                <p className="mt-3 border-t border-border pt-3 text-sm text-muted-foreground">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </LandingSlide>

      <LandingSlide
        panelId="cta"
        surfaceClassName="bg-gradient-to-b from-primary/15 to-background dark:from-primary/25 dark:to-background"
      >
        <div className="container mx-auto max-w-3xl text-center">
          <h2 className={cn(landingPanelHeadingClass, "mb-3 md:mb-4")}>
            Experimente na prática por 14 dias
          </h2>
          <p className={cn(landingPanelLeadClass, "mb-6 md:mb-8 md:text-lg")}>
            Entre, teste o fluxo completo por 14 dias e veja como a plataforma se adapta ao seu jeito
            de atender.
          </p>
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:justify-center md:gap-4">
            <Link href="/register">
              <Button
                size="lg"
                className="w-full bg-primary px-6 py-5 text-base font-semibold hover:bg-primary/90 sm:w-auto md:px-8 md:py-6 md:text-lg"
              >
                Começar teste grátis por 14 dias
              </Button>
            </Link>
            <Link href="/login">
              <Button
                size="lg"
                variant="outline"
                className="w-full border-border bg-card px-6 py-5 text-base sm:w-auto md:px-8 md:py-6 md:text-lg"
              >
                Fazer login
              </Button>
            </Link>
          </div>
          <footer className="mt-8 border-t border-border/60 pt-6 text-center text-sm text-muted-foreground md:mt-12 md:pt-8">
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