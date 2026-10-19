"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowRight, type LucideIcon } from "lucide-react";
import {
  cardTiltVariants,
  clinical3DSceneStyle,
  clinicalSpring,
} from "@/design/motion-presets";
import { GATEWAY_PATIENT, GATEWAY_PRO } from "@/lib/seo/gateway-onboarding-copy";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";

type Benefit = { title: string; text: string };

type Column = {
  href: string;
  title: string;
  mobileTitle: string;
  description: string;
  cta: string;
  icon: LucideIcon;
  benefits: readonly Benefit[];
  mobileOrder: string;
};

type Props = {
  columns: readonly Column[];
};

/**
 * Dois cards horizontais lado a lado.
 * Abaixo de cada um, uma tabela vertical de benefícios.
 */
export function AudienceBenefitColumns({ columns }: Props) {
  const reduced = useReducedMotion();
  const [openTip, setOpenTip] = useState<string | null>(null);

  return (
    <div
      id="beneficios-audiencia"
      style={reduced ? undefined : clinical3DSceneStyle}
      className="mx-auto mt-8 grid w-full max-w-5xl grid-cols-1 items-start gap-8 md:mt-6 md:grid-cols-2 md:gap-x-[calc(2rem+1cm)] md:gap-y-3"
    >
      {columns.map((column, index) => {
        const Icon = column.icon;
        return (
          <div key={column.href} className={cn("flex min-w-0 flex-col", column.mobileOrder)}>
            <motion.div
              initial={reduced ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                ...clinicalSpring,
                delay: reduced ? 0 : 0.08 + index * 0.06,
              }}
            >
              <motion.div
                variants={reduced ? undefined : cardTiltVariants}
                initial="rest"
                whileHover={reduced ? undefined : "hover"}
                whileTap={reduced ? undefined : "tap"}
              >
                <div className="relative">
                <Link
                  href={column.href}
                  aria-expanded={openTip === column.href}
                  aria-describedby={
                    openTip === column.href ? `dica-${column.href.slice(1)}` : undefined
                  }
                  onClick={(event) => {
                    if (window.matchMedia("(min-width: 768px)").matches) return;
                    if (openTip === column.href) return;
                    event.preventDefault();
                    setOpenTip(column.href);
                  }}
                  className={cn(
                    "group flex min-h-[7.5rem] flex-row items-center gap-4 rounded-2xl border border-border bg-card p-4 text-primary shadow-[var(--shadow-elevation-2)] transition-colors sm:p-5",
                    "hover:border-primary/40",
                    "dark:border-primary dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  )}
                >
                  <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary dark:bg-white/15 dark:text-primary-foreground">
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <h2 className="text-base font-semibold tracking-tight text-primary sm:text-xl dark:text-primary-foreground">
                      <span className="md:hidden">{column.mobileTitle}</span>
                      <span className="hidden md:inline">{column.title}</span>
                    </h2>
                    <p className="mt-1 hidden text-sm leading-snug text-primary/80 md:block dark:text-primary-foreground/85">
                      {column.description}
                    </p>
                    <span className="mt-2 hidden min-h-[2.75rem] items-center gap-1 text-sm font-semibold text-primary md:inline-flex dark:text-primary-foreground">
                      {column.cta}
                      <ArrowRight
                        className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </span>
                  </span>
                </Link>
                {openTip === column.href ? (
                  <div
                    id={`dica-${column.href.slice(1)}`}
                    role="tooltip"
                    className="absolute left-0 right-0 top-full z-20 mt-2 rounded-2xl border border-white/80 bg-white p-4 text-left text-sm leading-snug text-[#1d6fb8] shadow-[var(--shadow-elevation-2)] md:hidden"
                  >
                    <p>{column.description}</p>
                    <Link
                      href={column.href}
                      className="mt-3 inline-flex min-h-[2.75rem] items-center gap-1 text-sm font-semibold"
                    >
                      {column.cta}
                      <ArrowRight className="h-4 w-4" aria-hidden />
                    </Link>
                  </div>
                ) : null}
                </div>
              </motion.div>
            </motion.div>

            <table className="mt-4 hidden w-full border-separate border-spacing-y-2 text-left md:table">
              <caption className="sr-only">
                Benefícios para {column.title}
              </caption>
              <tbody>
                {column.benefits.map((benefit) => (
                  <tr key={benefit.title}>
                    <td className="rounded-xl border border-primary bg-primary px-3 py-3 align-top text-primary-foreground shadow-[var(--shadow-elevation-1)] dark:border-white dark:bg-white dark:text-[#1d6fb8]">
                      <p className="text-sm font-semibold text-primary-foreground dark:text-[#1d6fb8]">
                        {benefit.title}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-primary-foreground/90 dark:text-[#1d6fb8]/85">
                        {benefit.text}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

export function gatewayAudienceColumns(
  icons: { pro: LucideIcon; patient: LucideIcon },
): Column[] {
  return [
    {
      href: "/profissional",
      title: "Profissional de Saúde",
      mobileTitle: "Profissional de Saúde",
      mobileOrder: "order-2 md:order-1",
      description:
        "Copiloto do seu dia a dia. Lembra e automatiza prontuário, evoluções, agenda, financeiro, fiscal e a tomada de decisões clínicas.",
      icon: icons.pro,
      cta: "Entrar como profissional",
      benefits: [
        ...GATEWAY_PRO.benefits,
        ...GATEWAY_PRO.after.map((text, index) => ({
          title:
            index === 0
              ? "Do áudio ao texto"
              : index === 1
                ? "Você revisa e segue"
                : "Histórico alinhado",
          text,
        })),
      ],
    },
    {
      href: "/paciente",
      title: "Paciente ou usuário de saúde",
      mobileTitle: "Paciente/Usuário",
      mobileOrder: "order-1 md:order-2",
      description:
        "Assistente pessoal de saúde. Grava consultas e recomendações, lembra o que fazer, marca consultas e tira dúvidas pelo seu histórico.",
      icon: icons.patient,
      cta: "Entrar como paciente",
      benefits: [
        ...GATEWAY_PATIENT.benefits,
        ...GATEWAY_PATIENT.after.map((text, index) => ({
          title:
            index === 0
              ? "Tudo no mapa"
              : index === 1
                ? "Linguagem clara"
                : "Horário perto de você",
          text,
        })),
      ],
    },
  ];
}
