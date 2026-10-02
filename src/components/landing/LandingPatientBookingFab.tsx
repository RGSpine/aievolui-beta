"use client";

import { CalendarHeart } from "lucide-react";
import { TrackedCtaLink } from "@/components/analytics/TrackedCtaLink";
import { cn } from "@/lib/utils";

/**
 * CTA B2C flutuante (canto superior direito) — vitrine /buscar.
 * Pill azul primary + tooltip; não compete com os CTAs do profissional no hero.
 */
export function LandingPatientBookingFab({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "pointer-events-none fixed z-[60]",
        "right-3 top-[calc(0.65rem+env(safe-area-inset-top,0px))] md:right-5 md:top-[calc(0.85rem+env(safe-area-inset-top,0px))]",
        className,
      )}
    >
      <div className="group pointer-events-auto relative">
        <TrackedCtaLink
          href="/buscar"
          placement="hero_patient_buscar"
          aria-describedby="landing-patient-booking-tooltip"
          aria-label="Você quer marcar uma consulta? Acesse aqui."
          title="Você quer marcar uma consulta? Acesse aqui."
          className={cn(
            "inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-full",
            "bg-primary px-3.5 text-sm font-semibold text-primary-foreground",
            "shadow-[var(--shadow-elevation-2)] transition-transform duration-200",
            "hover:scale-[1.03] hover:bg-primary/90",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
            "md:min-h-12 md:gap-2.5 md:px-4 md:text-base",
          )}
        >
          <CalendarHeart className="h-5 w-5 shrink-0" aria-hidden />
          <span className="pr-0.5">Marcar consulta</span>
        </TrackedCtaLink>

        <div
          role="tooltip"
          id="landing-patient-booking-tooltip"
          className={cn(
            "pointer-events-none absolute right-0 top-full z-10 mt-2 hidden max-w-[15rem]",
            "rounded-2xl border border-border/80 bg-background/95 px-3 py-2 text-right",
            "text-xs font-medium leading-snug text-foreground shadow-[var(--shadow-elevation-2)] backdrop-blur-md",
            "opacity-0 transition-opacity duration-200",
            "md:block",
            "group-hover:opacity-100 group-focus-within:opacity-100",
          )}
        >
          <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">
            Você é paciente?
          </p>
          <p>Você quer marcar uma consulta? Acesse aqui.</p>
        </div>
      </div>
    </div>
  );
}
