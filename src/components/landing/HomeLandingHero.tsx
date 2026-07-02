import Link from "next/link";
import { HERO_CTA_CLASS } from "@/components/landing/landing-cta-styles";
import { LANDING_HERO } from "@/lib/seo/landing-copy";
import { cn } from "@/lib/utils";

/**
 * Hero renderizado no servidor — HTML semântico visível a crawlers e IAs
 * antes da hidratação do restante da landing (client).
 */
export function HomeLandingHero() {
  return (
    <section
      aria-labelledby="landing-hero-heading"
      className="relative bg-gradient-to-b from-muted via-primary/10 to-background px-4 pt-16 pb-12 dark:from-background dark:via-primary/20 dark:to-background md:pt-24 md:pb-16"
    >
      <div className="container mx-auto max-w-4xl text-center">
        <h1
          id="landing-hero-heading"
          className="mb-4 text-4xl leading-tight font-bold text-foreground md:text-6xl dark:text-white"
        >
          {LANDING_HERO.titleLine1}
          <br />
          <span className="text-primary">{LANDING_HERO.titleAccent}</span>
        </h1>
        <p className="mx-auto mb-8 max-w-2xl text-lg leading-relaxed text-muted-foreground md:text-xl dark:text-muted-foreground">
          {LANDING_HERO.subheadline}
        </p>
        <div className="mx-auto mb-10 flex w-full max-w-xl flex-col items-center gap-5">
          <Link
            href="/login"
            className={cn(
              HERO_CTA_CLASS,
              "bg-white text-primary hover:bg-muted dark:bg-white dark:text-primary dark:hover:bg-muted",
            )}
          >
            Fazer Login
          </Link>
          <Link
            href="/register"
            className={cn(
              HERO_CTA_CLASS,
              "bg-primary text-primary-foreground hover:bg-primary/90",
            )}
          >
            Cadastre-se e aproveite 14 dias grátis
          </Link>
          <a
            href="#como-funciona"
            className={cn(
              HERO_CTA_CLASS,
              "border border-border bg-white text-primary hover:bg-muted dark:border-border dark:bg-white dark:text-primary dark:hover:bg-muted",
            )}
          >
            Ver a plataforma
          </a>
          <Link
            href="/planos"
            className={cn(
              HERO_CTA_CLASS,
              "bg-primary text-primary-foreground hover:bg-primary/90",
            )}
          >
            Ver planos e preços
          </Link>
          <Link
            href="/como-baixar-app"
            className={cn(
              HERO_CTA_CLASS,
              "bg-white text-primary hover:bg-muted dark:bg-white dark:text-primary dark:hover:bg-muted",
            )}
          >
            Veja como baixar o app
          </Link>
        </div>
      </div>
    </section>
  );
}
