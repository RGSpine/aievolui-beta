import Link from "next/link";
import {
  HERO_CTA_PRIMARY_CLASS,
  HERO_CTA_PRIMARY_PANEL_CLASS,
  HERO_CTA_LOGIN_CLASS,
  HERO_CTA_LOGIN_PANEL_CLASS,
  HERO_CTA_SECONDARY_CLASS,
  HERO_CTA_SECONDARY_PANEL_CLASS,
} from "@/components/landing/landing-cta-styles";
import { LANDING_HERO } from "@/lib/seo/landing-copy";
import { landingHeroPanelSubheadlineClass } from "@/components/landing/landing-panel-styles";
import { cn } from "@/lib/utils";

type Props = {
  /** `panel` — primeiro slide do carrossel horizontal (onboarding). */
  variant?: "page" | "panel";
};

/**
 * Hero renderizado no servidor — HTML semântico visível a crawlers e IAs
 * antes da hidratação do restante da landing (client).
 */
export function HomeLandingHero({ variant = "page" }: Props) {
  const isPanel = variant === "panel";

  return (
    <section
      aria-labelledby="landing-hero-heading"
      className={cn(
        "relative w-full",
        isPanel
          ? "flex w-full shrink-0 flex-col md:min-h-0 md:flex-1 md:justify-center"
          : "bg-gradient-to-b from-muted via-primary/10 to-background px-4 pt-16 pb-12 dark:from-background dark:via-primary/20 dark:to-background md:pt-24 md:pb-16",
      )}
    >
      <div
        className={cn(
          "mx-auto w-full text-center @container/hero",
          isPanel ? "max-w-5xl max-md:px-0 px-2 sm:px-3 lg:max-w-6xl" : "container max-w-4xl px-4",
        )}
      >
        <h1
          id="landing-hero-heading"
          className={cn(
            "font-bold tracking-tight text-foreground dark:text-white",
            isPanel
              ? "mb-2.5 max-md:text-[clamp(1.55rem,calc(100cqw/11.4),3.5rem)] max-md:tracking-normal leading-[1.12] md:mb-4 md:text-[clamp(1.65rem,6.8vw,3.5rem)] md:tracking-tight"
              : "mb-5 text-4xl leading-[1.15] max-md:text-[clamp(1.55rem,calc(100cqw/11.4),3.5rem)] max-md:tracking-normal md:mb-6 md:text-6xl md:tracking-tight",
          )}
        >
          <span className="md:hidden max-md:overflow-x-hidden">
            <span className="block whitespace-nowrap">Faça seus atendimentos,</span>
            <span className="block text-primary">
              <span className="block whitespace-nowrap">deixe a burocracia com a</span>
              <span className="block text-center">IA</span>
            </span>
          </span>
          <span className="hidden md:inline">
            {LANDING_HERO.titleLine1}
            <br />
            <span className="text-primary">{LANDING_HERO.titleAccent}</span>
          </span>
        </h1>
        <p
          className={cn(
            isPanel
              ? cn(
                  landingHeroPanelSubheadlineClass,
                  "mb-3 max-w-sm sm:max-w-md md:mb-5 md:max-w-[44rem] lg:max-w-[54rem] lg:text-xl",
                )
              : cn(
                  "mx-auto font-medium text-foreground/88",
                  "[text-shadow:0_1px_0_rgb(255_255_255/0.85)] dark:text-foreground/92 dark:[text-shadow:0_1px_2px_rgb(0_0_0/0.35)]",
                  "mb-8 max-w-2xl text-xl leading-relaxed max-md:text-justify md:mb-10 md:text-center md:text-2xl",
                ),
          )}
        >
          {LANDING_HERO.subheadline}
        </p>
        <div
          className={cn(
            "mx-auto flex w-full flex-col items-center",
            isPanel ? "max-w-xl gap-2 pb-2 sm:max-w-2xl sm:gap-2.5 sm:pb-0 md:gap-3.5" : "max-w-xl gap-4 md:gap-5",
          )}
        >
          <Link
            href="/login"
            className={cn(
              isPanel ? HERO_CTA_LOGIN_PANEL_CLASS : HERO_CTA_LOGIN_CLASS,
              "bg-white text-primary hover:bg-muted dark:bg-white dark:text-primary dark:hover:bg-muted",
            )}
          >
            Fazer Login
          </Link>
          <Link
            href="/register"
            className={cn(
              isPanel ? HERO_CTA_PRIMARY_PANEL_CLASS : HERO_CTA_PRIMARY_CLASS,
              "bg-primary text-primary-foreground hover:bg-primary/90",
            )}
          >
            Cadastre-se (14 dias grátis)
          </Link>
          <Link
            href="/planos"
            className={cn(
              isPanel ? HERO_CTA_SECONDARY_PANEL_CLASS : HERO_CTA_SECONDARY_CLASS,
              "bg-primary text-primary-foreground hover:bg-primary/90",
            )}
          >
            Ver planos e preços
          </Link>
          <Link
            href="/como-baixar-app"
            className={cn(
              isPanel ? HERO_CTA_SECONDARY_PANEL_CLASS : HERO_CTA_SECONDARY_CLASS,
              "bg-white text-primary hover:bg-muted dark:bg-white dark:text-primary dark:hover:bg-muted",
            )}
          >
            Baixe o App
          </Link>
        </div>
      </div>
    </section>
  );
}
