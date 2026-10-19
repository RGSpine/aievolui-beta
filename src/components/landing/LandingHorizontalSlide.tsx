"use client";

import type { ReactNode } from "react";
import { motion } from "motion/react";
import { landingSlideVariants } from "@/design/motion-presets";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";
import {
  landingPanelContentClass,
  landingPanelInnerClass,
} from "@/components/landing/landing-panel-styles";

type Props = {
  id: string;
  children: ReactNode;
  isActive: boolean;
  className?: string;
  innerClassName?: string;
  surfaceClassName?: string;
  disableMotion?: boolean;
};

export function LandingHorizontalSlide({
  id,
  children,
  isActive,
  className,
  innerClassName,
  surfaceClassName,
  disableMotion = false,
}: Props) {
  const reduced = useReducedMotion();
  const motionEnabled = !disableMotion && !reduced;

  const innerClasses = cn(landingPanelInnerClass, "md:px-8", innerClassName);

  const body = (
    <div className={landingPanelContentClass}>{children}</div>
  );

  return (
    <section
      id={id}
      data-landing-panel={id}
      aria-hidden={!isActive}
      className={cn(
        "flex h-dvh min-w-full flex-[0_0_100%] basis-full snap-start snap-always flex-col !bg-transparent !bg-none",
        surfaceClassName,
        className,
      )}
    >
      {motionEnabled ? (
        <motion.div
          className={innerClasses}
          variants={landingSlideVariants}
          initial="hidden"
          animate={isActive ? "visible" : "hidden"}
        >
          {body}
        </motion.div>
      ) : (
        <div className={innerClasses}>{body}</div>
      )}
    </section>
  );
}
