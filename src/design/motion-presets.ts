/**
 * Clinical Calm — presets Motion (fluxos críticos ≤400ms)
 * @see https://motion.dev/
 */

import type { Transition, Variants } from "motion/react";

/** Spring clínico — responsivo, não exagerado */
export const clinicalSpring: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 32,
  mass: 0.85,
};

/** Entrada/saída de painéis — dentro do limite crítico */
export const clinicalPanelTransition: Transition = {
  duration: 0.32,
  ease: [0.25, 0.1, 0.25, 1],
};

export const evolutionFlowVariants: Variants = {
  initial: { opacity: 0, y: 12, scale: 0.98 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: clinicalPanelTransition,
  },
  exit: {
    opacity: 0,
    y: -8,
    scale: 0.98,
    transition: { duration: 0.22, ease: "easeIn" },
  },
};

export const recordButtonVariants: Variants = {
  idle: { scale: 1 },
  pulse: {
    scale: [1, 1.04, 1],
    transition: {
      duration: 2,
      repeat: Infinity,
      ease: "easeInOut",
    },
  },
  tap: { scale: 0.96, transition: { duration: 0.12 } },
};

/** CTA pill (ex.: white-label nos planos) — pulse mais suave que o mic */
export const clinicalCtaPillVariants: Variants = {
  idle: { scale: 1 },
  pulse: {
    scale: [1, 1.02, 1],
    transition: {
      duration: 2.5,
      repeat: Infinity,
      ease: "easeInOut",
    },
  },
  tap: { scale: 0.98, transition: { duration: 0.12 } },
};

export const processingDotVariants: Variants = {
  animate: {
    opacity: [0.4, 1, 0.4],
    transition: { duration: 1.2, repeat: Infinity, ease: "easeInOut" },
  },
};

/** Stagger para menus grouped list */
export const menuStaggerVariants: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.04, delayChildren: 0.02 },
  },
};

export const menuItemVariants: Variants = {
  hidden: { opacity: 0, x: -6 },
  show: { opacity: 1, x: 0, transition: clinicalPanelTransition },
};
