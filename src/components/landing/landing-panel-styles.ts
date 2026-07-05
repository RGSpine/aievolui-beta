import { cn } from "@/lib/utils";

/** Área rolável de cada painel — mobile com scroll vertical. */
export const landingPanelScrollClass =
  "landing-panel-scroll landing-panel-scroll-mobile max-md:touch-pan-y max-md:overscroll-y-contain";

/** Padding e overflow do container interno do painel. */
export const landingPanelInnerClass = cn(
  landingPanelScrollClass,
  "!overflow-y-auto md:!overflow-hidden",
  "!pt-[calc(4.25rem+env(safe-area-inset-top,0px))]",
  "!pb-[calc(9rem+env(safe-area-inset-bottom,0px))]",
  "md:!pt-[calc(5.5rem+env(safe-area-inset-top,0px))]",
  "md:!pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))]",
  "max-md:!px-11",
  "flex min-h-0 flex-1 flex-col md:justify-center",
);

/** Conteúdo do painel — altura natural no mobile para habilitar scroll. */
export const landingPanelContentClass = "w-full shrink-0";

export const landingPanelHeadingClass =
  "mb-2 text-center text-2xl font-bold tracking-tight text-foreground md:mb-3 md:text-4xl";

/** Azul accent + profundidade tipográfica — claro e escuro (todos os breakpoints). */
export const landingPanelMobileLeadAccentClass =
  "font-bold text-[color:var(--primary-light)] leading-snug [text-shadow:0_1px_0_rgb(255_255_255/0.92),0_2px_10px_rgb(29_111_184/0.22),0_1px_2px_rgb(29_111_184/0.35)] dark:[text-shadow:0_1px_3px_rgb(0_0_0/0.5),0_0_16px_rgb(96_165_250/0.4),0_1px_0_rgb(255_255_255/0.12)]";

/** Subtítulo de painel — azul accent com profundidade (mobile e desktop). */
export const landingPanelLeadClass = cn(
  "mx-auto mb-5 max-w-2xl text-center text-sm md:mb-8 md:text-lg md:leading-relaxed",
  landingPanelMobileLeadAccentClass,
);

/** Texto descritivo dentro de cards — azul accent com profundidade (mobile e desktop). */
export const landingPanelCardTextClass = cn(
  "mt-2 text-sm leading-snug md:mt-2 md:text-base md:leading-relaxed",
  landingPanelMobileLeadAccentClass,
);

/** Card com interior claro (tema light) quando a página está no dark mode. */
export const landingPanelCardLightInDarkShellClass =
  "dark:bg-white dark:border-[#e2e8f0] dark:shadow-[0_4px_12px_rgba(15,23,42,0.08)]";

/** Shell — cards Antes/Depois: light → azul do subtítulo; dark → card branco. */
export const landingPanelAntesDepoisCardShellClass = cn(
  "border-[color:var(--primary-light)] bg-[color:var(--primary-light)] shadow-[0_4px_12px_rgba(37,99,235,0.22)]",
  landingPanelCardLightInDarkShellClass,
);

/** Rótulo — card Antes: branco no light / cinza no dark. */
export const landingPanelAntesCardLabelClass = cn(
  "text-sm font-semibold uppercase tracking-wide text-white [text-shadow:none]",
  "dark:text-[#64748b] dark:[text-shadow:none]",
);

/** Lista — card Antes: branco no light / cinza no dark. */
export const landingPanelAntesCardMutedTextClass = cn(
  "text-sm leading-snug text-white [text-shadow:none]",
  "dark:font-normal dark:text-[#64748b] dark:[text-shadow:none]",
);

/** Rótulo e lista — card Depois: branco no light / azul no dark. */
export const landingPanelDepoisCardAccentLabelClass = cn(
  "text-sm font-semibold uppercase tracking-wide font-bold text-white [text-shadow:none]",
  "dark:text-[#2563eb] dark:[text-shadow:none]",
);

export const landingPanelDepoisCardAccentListTextClass = cn(
  "text-sm leading-snug font-bold text-white [text-shadow:none]",
  "dark:text-[#2563eb] dark:[text-shadow:none]",
);

export const landingPanelCardLightInDarkTitleClass =
  "text-base font-bold text-foreground dark:text-[#0f172a] md:text-xl";

/** Texto do card claro-in-dark — azul nítido no interior branco (sem glow). */
export const landingPanelCardLightInDarkTextClass = cn(
  landingPanelCardTextClass,
  "dark:font-bold dark:text-[#2563eb] dark:[text-shadow:none]",
  "md:dark:font-bold md:dark:text-[#2563eb] md:dark:[text-shadow:none]",
);

/** Rótulo accent dentro de card claro-in-dark (ex.: "Com a AI.Evolui"). */
export const landingPanelCardLightInDarkAccentLabelClass = cn(
  "text-sm font-semibold uppercase tracking-wide font-bold text-[color:var(--primary-light)] [text-shadow:none]",
  "dark:text-[#2563eb] dark:[text-shadow:none]",
);

/** Item de lista accent dentro de card claro-in-dark — azul nítido, sem glow. */
export const landingPanelCardLightInDarkAccentListTextClass = cn(
  "text-sm leading-snug font-bold text-[color:var(--primary-light)] [text-shadow:none]",
  "dark:text-[#2563eb] dark:[text-shadow:none]",
);

/** Texto cinza dentro de card claro-in-dark (ex.: lista "Antes"). */
export const landingPanelCardLightInDarkMutedTextClass = cn(
  "text-sm leading-snug text-muted-foreground",
  "dark:font-normal dark:text-[#64748b] dark:[text-shadow:none]",
  "md:dark:font-normal md:dark:text-[#64748b] md:dark:[text-shadow:none]",
);

/** Subtítulo do hero (painel 1) — dark: branco com profundidade. */
export const landingHeroPanelSubheadlineClass = cn(
  landingPanelLeadClass,
  "dark:font-bold dark:!text-white dark:![text-shadow:0_1px_0_rgb(255_255_255/0.15),0_1px_3px_rgb(0_0_0/0.5),0_2px_10px_rgb(0_0_0/0.28)]",
);

/** Links de navegação do header — claro: azul accent; escuro: branco com profundidade. */
export const landingHeaderNavLinkClass = cn(
  landingPanelMobileLeadAccentClass,
  "font-semibold transition-opacity hover:opacity-85",
  "dark:font-bold dark:!text-white dark:![text-shadow:0_1px_0_rgb(255_255_255/0.15),0_1px_3px_rgb(0_0_0/0.5),0_2px_10px_rgb(0_0_0/0.28)]",
);

/** Layout com card centralizado abaixo do título (mobile). */
export const landingPanelCardBelowHeadingLayoutClass =
  "flex min-h-[calc(100dvh-14rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex-col md:min-h-0";
export const landingMobileNavButtonClass =
  "pointer-events-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/80 bg-background/90 text-primary shadow-[var(--shadow-elevation-2)] backdrop-blur-md dark:border-white/15 dark:bg-card/90 dark:text-white";

/** Contorno dos mockups de dispositivo — claro: azul escuro; escuro: branco. */
export const landingDeviceMockupBorderClass =
  "border-[color:var(--primary-dark)] dark:border-white";

/** Detalhes metálicos dos mockups (botões laterais, dobradiça). */
export const landingDeviceMockupAccentDetailClass =
  "bg-[color:var(--primary-dark)] dark:bg-white/85";
