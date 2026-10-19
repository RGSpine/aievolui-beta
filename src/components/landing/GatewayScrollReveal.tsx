"use client";

import { useRef, type ReactNode } from "react";
import { motion, useInView } from "motion/react";
import {
  landingScrollRevealReducedVariants,
  landingScrollRevealVariants,
} from "@/design/motion-presets";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";

type Props = {
  children: ReactNode;
  className?: string;
};

/** Entrada progressiva no scroll da página (viewport do documento). */
export function GatewayScrollReveal({ children, className }: Props) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, amount: 0.22 });
  const variants = reduced
    ? landingScrollRevealReducedVariants
    : landingScrollRevealVariants;

  return (
    <motion.div
      ref={ref}
      className={cn(className)}
      initial="hidden"
      animate={isInView ? "visible" : "hidden"}
      variants={variants}
    >
      {children}
    </motion.div>
  );
}
