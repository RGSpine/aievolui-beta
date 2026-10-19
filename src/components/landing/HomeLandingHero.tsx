import { TrackedCtaLink } from "@/components/analytics/TrackedCtaLink";
import {
  HERO_CTA_PRIMARY_CLASS,
  HERO_CTA_PRIMARY_PANEL_CLASS,
  HERO_CTA_LOGIN_CLASS,
  HERO_CTA_LOGIN_PANEL_CLASS,
  HERO_CTA_APP_CLASS,
  HERO_CTA_APP_PANEL_CLASS,
  HERO_CTA_SECONDARY_CLASS,
  HERO_CTA_SECONDARY_PANEL_CLASS,
} from "@/components/landing/landing-cta-styles";
import { LANDING_HERO } from "@/lib/seo/landing-copy";
import {
  landingHeroPanelInnerClass,
  landingHeroPanelSectionClass,
  landingHeroPanelSubheadlineClass,
  landingPhotoSurfaceClass,
  landingPhotoTypeClass,
} from "@/components/landing/landing-panel-styles";
import { cn } from "@/lib/utils";

type Props = {
  /** `panel` — primeiro slide do carrossel horizontal (onboarding). */
  variant?: "page" | "panel";
};

/** Tipografia e CTAs padrão (desktop e landing vertical). */
const HERO_TITLE_CLASS =
  "mb-5 text-4xl font-bold leading-[1.15] tracking-tight text-foreground dark:text-white max-md:tracking-normal md:mb-6 md:text-6xl md:tracking-tight";

const HERO_SUBTITLE_CLASS = cn(
  "mx-auto mb-8 max-w-2xl text-center text-xl font-medium leading-relaxed text-foreground/88",
  "[text-shadow:0_1px_0_rgb(255_255_255/0.85)] dark:text-foreground/92 dark:[text-shadow:0_1px_2px_rgb(0_0_0/0.35)]",
  "max-md:text-justify md:mb-10 md:text-2xl",
);

const HERO_CTA_STACK_CLASS = "mx-auto flex w-full max-w-xl flex-col items-center gap-4 md:gap-5";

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
          ? landingHeroPanelSectionClass
          : "bg-gradient-to-b from-muted via-primary/10 to-background px-4 pt-16 pb-12 dark:from-background dark:via-primary/20 dark:to-background md:pt-24 md:pb-16",
      )}
    >
      <div
        className={cn(
          "mx-auto w-full text-center",
          isPanel
            ? cn(
                landingHeroPanelInnerClass,
                "!grid mx-auto h-[calc(100dvh-4.25rem-5.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] max-w-xl grid-rows-[auto_minmax(0,1fr)] items-center px-0 pt-1 text-center",
              )
            : "container max-w-4xl px-4",
        )}
      >
        <h1
          id="landing-hero-heading"
          className={cn(
            HERO_TITLE_CLASS,
            isPanel &&
              cn(
                "mb-0 mt-[1cm] text-center text-[1.35rem] leading-[1.12] md:mb-0 md:text-[clamp(1.75rem,2.2vw,2.15rem)]",
                landingPhotoTypeClass,
              ),
          )}
        >
          <span className="overflow-x-hidden">
            <span className="block whitespace-nowrap text-white">Faça seus atendimentos,</span>
            <span className="block text-primary">
              <span className="block whitespace-nowrap">deixe a burocracia com a</span>
              <span className="block text-center">IA</span>
            </span>
          </span>
        </h1>
        <p
          className={cn(
            isPanel ? landingHeroPanelSubheadlineClass : HERO_SUBTITLE_CLASS,
            isPanel && "hidden",
          )}
        >
          {LANDING_HERO.subheadline}
        </p>
        <div
          className={cn(
            HERO_CTA_STACK_CLASS,
            isPanel && "row-start-2 self-end !mb-0 !mt-0 w-full shrink-0 gap-2",
          )}
        >
          <TrackedCtaLink
            href="/login"
            placement="hero_login"
            className={cn(
              isPanel ? HERO_CTA_LOGIN_PANEL_CLASS : HERO_CTA_LOGIN_CLASS,
              "bg-white text-primary hover:bg-muted dark:bg-white dark:text-primary dark:hover:bg-muted",
              isPanel && landingPhotoSurfaceClass,
            )}
          >
            Fazer Login
          </TrackedCtaLink>
          <TrackedCtaLink
            href="/register"
            placement="hero_register"
            className={cn(
              isPanel ? HERO_CTA_PRIMARY_PANEL_CLASS : HERO_CTA_PRIMARY_CLASS,
              "bg-primary text-primary-foreground hover:bg-primary/90",
              isPanel && landingPhotoSurfaceClass,
            )}
          >
            Cadastre-se (14 dias grátis)
          </TrackedCtaLink>
          <TrackedCtaLink
            href="/planos"
            placement="hero_planos"
            className={cn(
              isPanel ? HERO_CTA_SECONDARY_PANEL_CLASS : HERO_CTA_SECONDARY_CLASS,
              "bg-primary text-primary-foreground hover:bg-primary/90",
              isPanel && landingPhotoSurfaceClass,
            )}
          >
            Ver planos e preços
          </TrackedCtaLink>
          <TrackedCtaLink
            href="/como-baixar-app"
            placement="hero_app"
            className={cn(
              isPanel ? HERO_CTA_APP_PANEL_CLASS : HERO_CTA_APP_CLASS,
              "bg-white text-primary hover:bg-muted dark:bg-white dark:text-primary dark:hover:bg-muted",
              isPanel && landingPhotoSurfaceClass,
            )}
          >
            Baixe o App
          </TrackedCtaLink>
        </div>
      </div>
    </section>
  );
}
