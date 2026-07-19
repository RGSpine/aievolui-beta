"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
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
  /** Ancestor rolável do painel landing (scroll vertical mobile). */
  scrollRootSelector?: string;
  /** Só anima em viewports mobile onde há scroll vertical no painel. */
  mobileOnly?: boolean;
};

/**
 * Entrada progressiva ao rolar dentro do painel (.landing-panel-scroll-mobile).
 * Cards inferiores começam esmaecidos/blur até cruzarem a viewport do painel.
 */
export function LandingScrollReveal({
  children,
  className,
  scrollRootSelector = ".landing-panel-scroll-mobile",
  mobileOnly = true,
}: Props) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const scrollRootRef = useRef<Element | null>(null);
  const [hasScrollRoot, setHasScrollRoot] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const syncMobile = () => setIsMobile(mq.matches);
    syncMobile();
    mq.addEventListener("change", syncMobile);

    const root = ref.current?.closest(scrollRootSelector);
    scrollRootRef.current = root instanceof HTMLElement ? root : null;
    setHasScrollRoot(scrollRootRef.current !== null);

    return () => mq.removeEventListener("change", syncMobile);
  }, [scrollRootSelector]);

  const shouldAnimate = !reduced && (!mobileOnly || isMobile) && hasScrollRoot;

  const isInView = useInView(ref, {
    once: true,
    amount: 0.32,
    root: hasScrollRoot ? scrollRootRef : undefined,
  });

  const variants = reduced ? landingScrollRevealReducedVariants : landingScrollRevealVariants;

  if (!shouldAnimate) {
    return (
      <div ref={ref} className={className}>
        {children}
      </div>
    );
  }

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
