"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  Brain,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileHeart,
  FileText,
  MapPinned,
  Mic,
  Shield,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { GatewayScrollReveal } from "@/components/landing/GatewayScrollReveal";
import {
  GATEWAY_PATIENT,
  GATEWAY_PRO,
  GATEWAY_SECURITY,
} from "@/lib/seo/gateway-onboarding-copy";
import { cn } from "@/lib/utils";

const PRO_BENEFIT_ICONS = [Sparkles, Clock, Stethoscope] as const;
const PRO_STEP_ICONS = [Mic, Brain, FileText] as const;
const PATIENT_BENEFIT_ICONS = [MapPinned, FileHeart, CalendarClock] as const;

/** Cards da landing do paciente sobre a foto: superfície clara, sombra alta. */
const PATIENT_PHOTO_CARD =
  "!shadow-[0_18px_40px_rgba(12,18,34,0.45)] ring-1 ring-white/80";

function SectionShell({
  id,
  className,
  children,
}: {
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={cn("scroll-mt-24 px-4 py-14 md:py-20", className)}
    >
      <div className="container mx-auto max-w-6xl">{children}</div>
    </section>
  );
}

function AudienceEyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="mb-3 text-center text-sm font-medium tracking-wide text-primary">
      {children}
    </p>
  );
}

function SectionHeading({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h2
      className={cn(
        "mb-3 text-center text-3xl font-bold tracking-tight text-foreground md:text-4xl",
        className,
      )}
    >
      {children}
    </h2>
  );
}

function SectionLead({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "mx-auto mb-10 max-w-2xl text-center text-muted-foreground md:mb-12",
        className,
      )}
    >
      {children}
    </p>
  );
}

function BeforeAfterGrid({
  before,
  after,
  light = false,
}: {
  before: readonly string[];
  after: readonly string[];
  light?: boolean;
}) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card
        className={
          light
            ? cn("border-[#e2e8f0] bg-white", PATIENT_PHOTO_CARD)
            : "border-border bg-background"
        }
      >
        <CardContent className="pt-6">
          <p
            className={cn(
              "mb-4 text-sm font-semibold uppercase tracking-wide",
              light ? "text-[#64748b]" : "text-muted-foreground",
            )}
          >
            Antes
          </p>
          <ul className={cn("space-y-3", light ? "text-[#0f172a]" : "text-foreground/90")}>
            {before.map((line) => (
              <li key={line} className="flex gap-2">
                <span className={light ? "text-[#64748b]" : "text-muted-foreground"} aria-hidden>
                  —
                </span>
                {line}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      <Card
        className={
          light
            ? cn("border-white/30 bg-[#2563eb] text-white", PATIENT_PHOTO_CARD)
            : "border-primary/30 bg-primary/10 dark:border-primary/40 dark:bg-primary/15"
        }
      >
        <CardContent className="pt-6">
          <p
            className={cn(
              "mb-4 text-sm font-semibold uppercase tracking-wide",
              light ? "text-white" : "text-primary",
            )}
          >
            Com a AI.Evolui
          </p>
          <ul className={cn("space-y-3", light ? "text-white" : "text-foreground")}>
            {after.map((line) => (
              <li key={line} className="flex gap-2">
                <CheckCircle2
                  className={cn("mt-0.5 h-5 w-5 shrink-0", light ? "text-white" : "text-primary")}
                />
                {line}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

function FeatureList({
  items,
  light = false,
}: {
  items: readonly string[];
  light?: boolean;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {items.map((item) => (
        <div
          key={item}
          className={cn(
            "flex items-start gap-3 rounded-xl border px-4 py-3 shadow-[var(--shadow-elevation-1)]",
            light
              ? cn("border-[#e2e8f0] bg-white text-[#0f172a]", PATIENT_PHOTO_CARD)
              : "border-border bg-card text-foreground",
          )}
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <span>{item}</span>
        </div>
      ))}
    </div>
  );
}

/** Blocos de onboarding do paciente — reutilizáveis em `/` e `/paciente`. */
export function PatientOnboardingSections({
  showClosingCta = true,
  onPhoto = false,
}: {
  showClosingCta?: boolean;
  /** Página inicial do paciente: foto fixa, sem alternar claro/escuro. */
  onPhoto?: boolean;
}) {
  const headingOnPhoto = onPhoto ? "text-white" : undefined;
  const leadOnPhoto = onPhoto ? "font-medium text-white/90" : undefined;
  return (
    <>
      <SectionShell id="para-pacientes" className="bg-transparent">
        <GatewayScrollReveal>
          <SectionHeading className={headingOnPhoto}>
            {onPhoto ? GATEWAY_PATIENT.heroTitle : GATEWAY_PATIENT.title}
          </SectionHeading>
          <SectionLead className={cn(onPhoto ? leadOnPhoto : "font-bold text-white")}>
            {GATEWAY_PATIENT.lead}
          </SectionLead>
          <div className="grid gap-4 md:grid-cols-3">
            {GATEWAY_PATIENT.benefits.map((item, index) => {
              const Icon = PATIENT_BENEFIT_ICONS[index] ?? MapPinned;
              return (
                <Card
                  key={item.title}
                  className={cn(
                    "border-[#e2e8f0] bg-white text-left",
                    onPhoto
                      ? PATIENT_PHOTO_CARD
                      : "!shadow-[0_1px_0_rgba(255,255,255,0.55),0_10px_24px_rgba(12,18,34,0.46)]",
                  )}
                >
                  <CardContent className="flex gap-3 pt-6">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#2563eb]/15 text-[#2563eb]">
                      <Icon className="h-5 w-5" aria-hidden />
                    </div>
                    <div>
                      <p className="font-semibold text-[#0f172a]">{item.title}</p>
                      <p className="mt-1 text-sm leading-snug text-[#334155]">{item.text}</p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </GatewayScrollReveal>
      </SectionShell>

      <SectionShell id="como-funciona-paciente" className={onPhoto ? "bg-transparent" : "bg-card"}>
        <GatewayScrollReveal>
          <SectionHeading className={headingOnPhoto}>{GATEWAY_PATIENT.stepsTitle}</SectionHeading>
          <SectionLead className={leadOnPhoto}>{GATEWAY_PATIENT.stepsLead}</SectionLead>
          <div className="grid gap-6 md:grid-cols-3">
            {GATEWAY_PATIENT.steps.map((step, index) => {
              const Icon = PATIENT_BENEFIT_ICONS[index] ?? MapPinned;
              return (
                <Card
                  key={step.title}
                  className={
                    onPhoto
                      ? cn("border-white/30 bg-[#2563eb] text-white", PATIENT_PHOTO_CARD)
                      : "border-border bg-background transition-colors hover:border-primary/40"
                  }
                >
                  <CardContent className="pt-6 text-center">
                    <div className="mb-4 flex justify-center">
                      <div
                        className={cn(
                          "flex h-16 w-16 items-center justify-center rounded-full",
                          onPhoto ? "bg-white/15 text-white" : "bg-primary/15 text-primary",
                        )}
                      >
                        <Icon className="h-8 w-8" aria-hidden />
                      </div>
                    </div>
                    <h3 className={cn("text-xl font-bold", onPhoto ? "text-white" : "text-foreground")}>
                      {step.title}
                    </h3>
                    <p className={cn("mt-2", onPhoto ? "text-white" : "text-muted-foreground")}>
                      {step.text}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </GatewayScrollReveal>
      </SectionShell>

      <SectionShell
        id="antes-depois-paciente"
        className={onPhoto ? "bg-transparent" : "bg-muted/60 dark:bg-background"}
      >
        <GatewayScrollReveal>
          <SectionHeading className={headingOnPhoto}>{GATEWAY_PATIENT.beforeAfterTitle}</SectionHeading>
          <SectionLead className={leadOnPhoto}>{GATEWAY_PATIENT.beforeAfterLead}</SectionLead>
          <BeforeAfterGrid
            before={GATEWAY_PATIENT.before}
            after={GATEWAY_PATIENT.after}
            light={onPhoto}
          />
        </GatewayScrollReveal>
      </SectionShell>

      <SectionShell id="espaco-paciente" className={onPhoto ? "bg-transparent" : "bg-card"}>
        <GatewayScrollReveal>
          <SectionHeading className={headingOnPhoto}>{GATEWAY_PATIENT.featuresTitle}</SectionHeading>
          <SectionLead className={leadOnPhoto}>{GATEWAY_PATIENT.featuresLead}</SectionLead>
          <FeatureList items={GATEWAY_PATIENT.features} light={onPhoto} />
          {showClosingCta ? (
            <div className="mt-10 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
              <Button asChild size="lg" className="min-h-[2.75rem] bg-primary text-white hover:bg-primary/90">
                <Link href="/paciente/login">{GATEWAY_PATIENT.ctaPrimary}</Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className={cn(
                  "min-h-[2.75rem]",
                  onPhoto && "border-white/80 bg-white text-[#2563eb] hover:bg-[#f8fafc] hover:text-[#2563eb]",
                )}
              >
                <Link href="/cadastro-paciente">{GATEWAY_PATIENT.ctaSecondary}</Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="ghost"
                className={cn(
                  "min-h-[2.75rem] hover:bg-primary/10",
                  onPhoto ? "text-white hover:bg-white/10 hover:text-white" : "text-primary",
                )}
              >
                <Link href="/vitrine">{GATEWAY_PATIENT.ctaTertiary}</Link>
              </Button>
            </div>
          ) : null}
        </GatewayScrollReveal>
      </SectionShell>
    </>
  );
}

/**
 * Onboarding vertical da home-gateway: continuidade para profissionais (migrado)
 * e narrativa nova para pacientes.
 */
export function GatewayOnboarding() {
  return (
    <div data-audience="gateway-onboarding" className="bg-background text-foreground">
      <SectionShell
        id="para-profissionais"
        className="border-t border-border bg-card"
      >
        <GatewayScrollReveal>
          <AudienceEyebrow>{GATEWAY_PRO.eyebrow}</AudienceEyebrow>
          <SectionHeading>{GATEWAY_PRO.title}</SectionHeading>
          <SectionLead>{GATEWAY_PRO.lead}</SectionLead>
          <div className="grid gap-6 md:grid-cols-3">
            {GATEWAY_PRO.benefits.map((item, index) => {
              const Icon = PRO_BENEFIT_ICONS[index] ?? Sparkles;
              return (
                <div key={item.title} className="flex gap-3 text-left">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                    <Icon className="h-5 w-5" aria-hidden />
                  </div>
                  <div>
                    <p className="font-semibold text-foreground">{item.title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{item.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </GatewayScrollReveal>
      </SectionShell>

      <SectionShell className="bg-background">
        <GatewayScrollReveal>
          <SectionHeading>{GATEWAY_PRO.stepsTitle}</SectionHeading>
          <SectionLead>{GATEWAY_PRO.stepsLead}</SectionLead>
          <div className="grid gap-6 md:grid-cols-3">
            {GATEWAY_PRO.steps.map((step, index) => {
              const Icon = PRO_STEP_ICONS[index] ?? Mic;
              return (
                <Card
                  key={step.title}
                  className="border-border bg-card transition-colors hover:border-primary/40"
                >
                  <CardContent className="pt-6 text-center">
                    <div className="mb-4 flex justify-center">
                      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/15">
                        <Icon className="h-8 w-8 text-primary" aria-hidden />
                      </div>
                    </div>
                    <h3 className="text-xl font-bold text-foreground">{step.title}</h3>
                    <p className="mt-2 text-muted-foreground">{step.text}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </GatewayScrollReveal>
      </SectionShell>

      <SectionShell className="bg-muted/60 dark:bg-background">
        <GatewayScrollReveal>
          <SectionHeading>{GATEWAY_PRO.beforeAfterTitle}</SectionHeading>
          <SectionLead>{GATEWAY_PRO.beforeAfterLead}</SectionLead>
          <BeforeAfterGrid before={GATEWAY_PRO.before} after={GATEWAY_PRO.after} />
        </GatewayScrollReveal>
      </SectionShell>

      <SectionShell className="bg-card">
        <GatewayScrollReveal>
          <SectionHeading>{GATEWAY_PRO.featuresTitle}</SectionHeading>
          <SectionLead>{GATEWAY_PRO.featuresLead}</SectionLead>
          <FeatureList items={GATEWAY_PRO.features} />
          <div className="mt-10 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Button asChild size="lg" className="min-h-[2.75rem]">
              <Link href="/register">{GATEWAY_PRO.ctaPrimary}</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="min-h-[2.75rem]">
              <Link href="/profissional">{GATEWAY_PRO.ctaSecondary}</Link>
            </Button>
          </div>
        </GatewayScrollReveal>
      </SectionShell>

      <PatientOnboardingSections showClosingCta />

      <SectionShell
        id="seguranca"
        className="border-y border-border bg-background"
      >
        <GatewayScrollReveal>
          <div className="mb-6 flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Shield className="h-7 w-7" aria-hidden />
            </div>
          </div>
          <SectionHeading>{GATEWAY_SECURITY.title}</SectionHeading>
          <SectionLead>{GATEWAY_SECURITY.lead}</SectionLead>
          <ul className="mx-auto max-w-2xl space-y-3 text-foreground/90">
            {GATEWAY_SECURITY.items.map((item) => (
              <li key={item} className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                {item}
              </li>
            ))}
          </ul>
        </GatewayScrollReveal>
      </SectionShell>

      <SectionShell className="bg-gradient-to-b from-primary/10 to-background pb-16 dark:from-primary/20 md:pb-24">
        <GatewayScrollReveal>
          <SectionHeading>Escolha seu espaço e comece</SectionHeading>
          <SectionLead>
            Profissionais e pacientes usam a mesma plataforma — cada um no fluxo certo.
          </SectionLead>
          <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Button asChild size="lg" className="min-h-[2.75rem]">
              <Link href="/profissional">Espaço do profissional</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="min-h-[2.75rem]">
              <Link href="/paciente">Espaço do paciente</Link>
            </Button>
          </div>
          <footer className="mt-12 border-t border-border/60 pt-6 text-center text-sm text-muted-foreground">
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
        </GatewayScrollReveal>
      </SectionShell>
    </div>
  );
}
