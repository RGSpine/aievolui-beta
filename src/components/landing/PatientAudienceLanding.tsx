"use client";

import Link from "next/link";
import Image from "next/image";
import { motion } from "motion/react";
import { ArrowDown, ArrowRight } from "lucide-react";
import {
  clinicalPanelTransition,
  ctaDepthVariants,
} from "@/design/motion-presets";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { Button } from "@/components/ui/button";
import { PatientOnboardingSections } from "@/components/landing/GatewayOnboarding";

/**
 * Landing paciente — mesma linguagem azul/branco do pro (Clinical Calm).
 */
export function PatientAudienceLanding() {
  const reduced = useReducedMotion();

  return (
    <div data-audience="paciente" className="relative text-foreground">
      <div className="pointer-events-none fixed inset-0 z-0">
        <Image
          src="/imagem%20de%20fundo%20p%C3%A1gina%20principal.jpg"
          alt="imagem de fundo página principal"
          fill
          priority
          unoptimized
          sizes="100vw"
          className="hidden object-cover object-center md:block"
        />
        <Image
          src="/imagem%20de%20fundo%20p%C3%A1gina%20principal%20mobile.jpg"
          alt="imagem de fundo página principal mobile"
          fill
          priority
          unoptimized
          sizes="100vw"
          className="object-cover object-center md:hidden"
        />
        <div aria-hidden className="absolute inset-0 bg-[#0c1222]/72" />
      </div>

      <div className="relative z-10 isolate min-h-[100dvh]">
        <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-5xl flex-col px-4 py-8 safe-area-pt safe-area-pb md:px-8 md:py-12">
          <header className="flex flex-col items-center text-center">
            <Link
              href="/"
              className="inline-flex min-h-[2.75rem] flex-col items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Image
                src="/logo-dark.png"
                alt=""
                width={264}
                height={183}
                className="block h-16 w-auto object-contain drop-shadow-[0_6px_14px_rgba(12,18,34,0.5)] md:h-20"
                unoptimized
                priority
              />
              <span className="text-3xl font-bold tracking-tight text-white [text-shadow:0_1px_0_rgba(255,255,255,0.62),0_2px_1px_rgba(12,18,34,0.45),0_8px_16px_rgba(12,18,34,0.4)] md:text-5xl">
                AI Evolui
              </span>
            </Link>
          </header>

          <main className="flex flex-1 flex-col justify-center py-12 md:py-16">
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={clinicalPanelTransition}
              className="mx-auto max-w-2xl text-center"
            >
              <h1 className="text-4xl font-semibold tracking-tight text-white md:text-5xl">
                Seu Mapa de Saúde, com{" "}
                <span className="text-[#60a5fa]">clareza</span>
              </h1>
              <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-white/85 md:text-lg">
                Organize exames, acompanhe sua saúde e encontre horários
                disponíveis perto de você — no seu ritmo.
              </p>

              <div className="mt-8 flex w-full flex-col gap-[0.5cm] md:flex-row md:gap-3">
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
                    className="min-h-[3rem] w-full bg-primary text-base font-semibold text-white hover:bg-primary/90"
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
                  className="min-h-[3rem] w-full border-white/80 bg-white text-base font-semibold text-[#2563eb] hover:bg-[#f8fafc] hover:text-[#2563eb] md:flex-1"
                >
                  <Link href="/cadastro-paciente">Criar conta</Link>
                </Button>
                <Link
                  href="/vitrine"
                  className="inline-flex min-h-[3rem] w-full items-center justify-center rounded-md bg-primary px-6 text-base font-semibold text-white shadow-xl transition-colors hover:bg-primary/90 md:flex-1"
                >
                  Ver vitrine
                </Link>
              </div>
              <div className="mt-[0.5cm] flex w-full flex-col items-stretch gap-[0.5cm] md:mt-4 md:items-center">
                <Button
                  asChild
                  size="lg"
                  className="min-h-[3rem] w-full bg-white text-base font-semibold text-[#2563eb] hover:bg-[#f8fafc] hover:text-[#2563eb] md:w-full"
                >
                  <Link href="/como-baixar-app">Baixe o App</Link>
                </Button>
                <a
                  href="#para-pacientes"
                  className="inline-flex min-h-[2.75rem] items-center gap-2 text-sm font-medium text-white/80 transition-colors hover:text-white"
                >
                  Conhecer os benefícios
                  <ArrowDown className="h-4 w-4" aria-hidden />
                </a>
              </div>
            </motion.div>
          </main>
        </div>
      </div>

      <PatientOnboardingSections showClosingCta onPhoto />
    </div>
  );
}
