"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "motion/react";
import { ArrowDown, ArrowRight, Menu, X } from "lucide-react";
import {
  clinicalPanelTransition,
  ctaDepthVariants,
} from "@/design/motion-presets";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { Button } from "@/components/ui/button";
import { PatientOnboardingSections } from "@/components/landing/GatewayOnboarding";
import { GATEWAY_PATIENT } from "@/lib/seo/gateway-onboarding-copy";
import { cn } from "@/lib/utils";

const PATIENT_NAV = [
  { href: "#inicio", label: "Início" },
  { href: "#para-pacientes", label: "Benefícios" },
  { href: "#como-funciona-paciente", label: "Como funciona" },
  { href: "#antes-depois-paciente", label: "Antes e depois" },
  { href: "#espaco-paciente", label: "Para Você" },
] as const;

function PatientBrand({ className }: { className?: string }) {
  return (
    <Link
      href="/paciente"
      className={cn(
        "inline-flex min-h-[2.75rem] min-w-0 items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <Image
        src="/logo-light.png"
        alt=""
        width={258}
        height={168}
        className="block h-11 w-auto shrink-0 object-contain object-left md:h-12"
        unoptimized
        priority
      />
      <span className="truncate text-xl font-bold leading-tight text-foreground md:text-2xl">
        AI.Evolui
      </span>
    </Link>
  );
}

function PatientLandingSidebar({
  open,
  onNavigate,
}: {
  open: boolean;
  onNavigate: () => void;
}) {
  return (
    <aside
      id="paciente-menu"
      className={cn(
        "fixed z-40 flex max-h-[calc(100dvh-6.5rem)] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-elevation-3)]",
        "left-3 top-[4.75rem] w-[min(18rem,calc(100vw-1.5rem))] p-4",
        "lg:left-5 lg:top-5 lg:max-h-[calc(100dvh-2.5rem)]",
        open ? "flex" : "hidden lg:flex",
      )}
      aria-label="Navegação da página do paciente"
    >
      <PatientBrand className="hidden lg:inline-flex" />
      <nav className="mt-1 min-h-0 flex-1 overflow-y-auto lg:mt-5" aria-label="Seções">
        <ul className="space-y-1">
          {PATIENT_NAV.map((item) => (
            <li key={item.href}>
              <a
                href={item.href}
                onClick={onNavigate}
                className="flex min-h-[2.75rem] items-center rounded-lg px-3 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-4 flex flex-col gap-2 border-t border-border pt-4">
        <Button asChild className="min-h-[2.75rem] bg-primary text-white hover:bg-primary/90">
          <Link href="/paciente/login" onClick={onNavigate}>
            Entrar
          </Link>
        </Button>
        <Button asChild variant="outline" className="min-h-[2.75rem]">
          <Link href="/cadastro-paciente" onClick={onNavigate}>
            Criar conta
          </Link>
        </Button>
      </div>
    </aside>
  );
}

/**
 * Landing paciente — mesma linguagem azul/branco do pro (Clinical Calm).
 */
export function PatientAudienceLanding() {
  const reduced = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <div data-audience="paciente" className="relative text-foreground">
      <div className="pointer-events-none fixed inset-0 z-0">
        <Image
          src="/paciente-fundo-desktop.jpg"
          alt=""
          fill
          priority
          unoptimized
          sizes="100vw"
          className="hidden object-cover object-[72%_center] md:block"
        />
        <Image
          src="/paciente-fundo-mobile.jpg"
          alt=""
          fill
          priority
          unoptimized
          sizes="100vw"
          className="object-cover object-[68%_center] md:hidden"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-[#0c1222]/58 md:bg-gradient-to-r md:from-[#0c1222]/82 md:via-[#0c1222]/52 md:to-[#0c1222]/18"
        />
      </div>

      <div className="relative z-50 lg:hidden">
        <div className="fixed left-3 right-3 top-3 z-50 flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3 py-2 shadow-[var(--shadow-elevation-3)] safe-area-pt">
          <PatientBrand />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-11 w-11 shrink-0"
            aria-expanded={menuOpen}
            aria-controls="paciente-menu"
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
          </Button>
        </div>
      </div>

      {menuOpen ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-[#0c1222]/45 lg:hidden"
          aria-label="Fechar menu"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}

      <PatientLandingSidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />

      <div id="inicio" className="relative z-10 isolate min-h-[100dvh] scroll-mt-28">
        <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col px-4 pb-8 pt-24 safe-area-pb md:px-8 md:pb-12 lg:max-w-none lg:px-8 lg:pt-16">
          <main className="flex flex-1 flex-col justify-center py-8 md:py-16">
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={clinicalPanelTransition}
              className="mx-auto w-full max-w-2xl text-center lg:ml-[max(21rem,calc(50%-24rem))] lg:mr-8 lg:w-[min(48rem,calc(100%-23rem))] lg:max-w-none"
            >
              <h1 className="text-3xl font-semibold leading-tight tracking-tight text-white md:text-5xl lg:text-6xl lg:leading-[1.12]">
                {GATEWAY_PATIENT.heroTitle}
              </h1>
              <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-white/90 md:text-lg lg:mt-5 lg:max-w-2xl lg:text-xl">
                Organize exames, acompanhe sua saúde e encontre horários
                disponíveis perto de você — no seu ritmo.
              </p>

              <div className="mt-8 flex w-full flex-col gap-[0.5cm] md:flex-row md:gap-3 lg:mt-10">
                <motion.div
                  variants={reduced ? undefined : ctaDepthVariants}
                  initial="idle"
                  whileHover={reduced ? undefined : "hover"}
                  whileTap={reduced ? undefined : "tap"}
                  className="w-full md:flex-1"
                >
                  <Button
                    asChild
                    size="lg"
                    className="min-h-[3rem] w-full bg-primary text-base font-semibold text-white hover:bg-primary/90 lg:min-h-[3.5rem] lg:text-lg"
                  >
                    <Link href="/paciente/login">
                      Entrar
                      <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
                    </Link>
                  </Button>
                </motion.div>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="min-h-[3rem] w-full border-white/80 bg-white text-base font-semibold text-[#2563eb] hover:bg-[#f8fafc] hover:text-[#2563eb] md:flex-1 lg:min-h-[3.5rem] lg:text-lg"
                >
                  <Link href="/cadastro-paciente">Criar conta</Link>
                </Button>
                <Link
                  href="/vitrine"
                  className="inline-flex min-h-[3rem] w-full items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-white shadow-xl transition-colors hover:bg-primary/90 md:flex-1 lg:min-h-[3.5rem] lg:text-lg"
                >
                  Ver vitrine
                </Link>
              </div>
              <div className="mt-[0.5cm] flex w-full flex-col items-center gap-[0.5cm] md:mt-4">
                <Button
                  asChild
                  size="lg"
                  className="min-h-[3rem] w-full bg-white text-base font-semibold text-[#2563eb] hover:bg-[#f8fafc] hover:text-[#2563eb] lg:min-h-[3.5rem] lg:text-lg"
                >
                  <Link href="/como-baixar-app">Baixe o App</Link>
                </Button>
                <a
                  href="#para-pacientes"
                  className="inline-flex min-h-[2.75rem] items-center gap-2 text-sm font-medium text-white/90 transition-colors hover:text-white lg:text-base"
                >
                  Conhecer os benefícios
                  <ArrowDown className="h-4 w-4" aria-hidden />
                </a>
              </div>
            </motion.div>
          </main>
        </div>
      </div>

      <div className="relative z-10 lg:pl-[20rem]">
        <PatientOnboardingSections showClosingCta onPhoto />
      </div>
    </div>
  );
}
