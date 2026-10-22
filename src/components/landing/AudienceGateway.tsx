"use client";

import Link from "next/link";
import Image from "next/image";
import { motion } from "motion/react";
import { HeartPulse, Stethoscope } from "lucide-react";
import { clinicalPanelTransition } from "@/design/motion-presets";
import {
  AudienceBenefitColumns,
  gatewayAudienceColumns,
} from "@/components/landing/AudienceBenefitColumn";
import { useReducedMotion } from "@/lib/use-reduced-motion";

/**
 * Home-gateway: escolha de audiência (profissional × paciente).
 * Estética alinhada ao Clinical Calm do pro — azul/branco predominantes.
 */
export function AudienceGateway() {
  const reduced = useReducedMotion();
  const columns = gatewayAudienceColumns({ pro: Stethoscope, patient: HeartPulse });

  return (
    <div data-audience="gateway" className="relative min-h-[100dvh] text-foreground">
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

      <div className="relative z-10">
        <div className="mx-auto flex w-full max-w-5xl flex-col px-4 py-8 safe-area-pt md:px-8 md:py-12">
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
                className="block h-16 w-auto object-contain md:h-20"
                unoptimized
                priority
              />
              <span className="text-3xl font-semibold tracking-tight text-white md:text-5xl">
                AI Evolui
              </span>
            </Link>
          </header>

          <main className="flex flex-col py-8 md:py-4">
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={clinicalPanelTransition}
              className="mx-auto max-w-2xl text-center"
            >
              <h1 className="text-3xl font-semibold tracking-tight text-white md:text-4xl">
                Assistente de saúde para pacientes e profissionais
              </h1>
              <p className="mx-auto mt-3 max-w-2xl text-base leading-relaxed text-white/85">
                Conectamos os dois lados: você pode enviar as informações para o seu
                profissional (médico, nutricionista, psicólogo etc.) e ele para você,
                além de poderem marcar consultas de forma automática.
              </p>
            </motion.div>

            <AudienceBenefitColumns columns={columns} />
          </main>

          <footer className="border-t border-white/25 py-6 text-center text-sm text-white/80">
            <p>© {new Date().getFullYear()} AI Evolui. Todos os direitos reservados.</p>
            <p className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
              <Link
                href="/terms"
                className="inline-flex min-h-[2.75rem] items-center underline-offset-2 hover:text-white hover:underline"
              >
                Termos de Uso
              </Link>
              <Link
                href="/privacidade"
                className="inline-flex min-h-[2.75rem] items-center underline-offset-2 hover:text-white hover:underline"
              >
                Política de Privacidade
              </Link>
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
}
