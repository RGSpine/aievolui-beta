/** Classes compartilhadas dos CTAs do hero (server + client). */
export const HERO_CTA_CLASS =
  "flex w-full items-center justify-center rounded-md px-6 text-center font-semibold leading-tight shadow-xl transition-all hover:scale-[1.02] hover:shadow-2xl whitespace-normal";

/** CTAs do painel horizontal — mobile confortável; desktop cabe em 100% zoom (h-dvh). */
export const HERO_CTA_PRIMARY_PANEL_CLASS =
  `${HERO_CTA_CLASS} min-h-[3rem] px-4 py-2 text-lg sm:min-h-[3.25rem] sm:text-xl md:min-h-[2.75rem] md:px-5 md:py-2 md:text-base lg:min-h-[3rem] lg:text-lg`;

export const HERO_CTA_LOGIN_PANEL_CLASS =
  `${HERO_CTA_CLASS} min-h-[2.75rem] px-4 py-2 text-xl sm:min-h-[3rem] sm:text-2xl md:min-h-[2.75rem] md:px-5 md:py-2 md:text-base lg:min-h-[3rem] lg:text-lg`;

export const HERO_CTA_SECONDARY_PANEL_CLASS =
  `${HERO_CTA_CLASS} min-h-[2.75rem] px-4 py-2 text-lg shadow-[var(--shadow-elevation-2)] sm:min-h-[3rem] sm:text-xl md:min-h-[2.65rem] md:px-5 md:py-2 md:text-base lg:min-h-[2.85rem] lg:text-lg`;

export const HERO_CTA_APP_PANEL_CLASS =
  `${HERO_CTA_CLASS} min-h-[3rem] px-4 py-2 text-xl shadow-[var(--shadow-elevation-2)] sm:min-h-[3.25rem] sm:text-2xl md:min-h-[2.65rem] md:px-5 md:py-2 md:text-base lg:min-h-[2.85rem] lg:text-lg`;

/** CTAs principais do hero — login e cadastro (página vertical legada). */
export const HERO_CTA_PRIMARY_CLASS =
  `${HERO_CTA_CLASS} min-h-[5.25rem] text-3xl sm:min-h-[5.75rem] sm:px-8 sm:text-4xl`;

/** CTA "Fazer Login" — destaque moderado acima do primário legado. */
export const HERO_CTA_LOGIN_CLASS =
  `${HERO_CTA_CLASS} min-h-[5.5rem] text-4xl sm:min-h-[6.25rem] sm:px-8 sm:text-5xl`;

/** CTAs secundários do hero — planos e app (página vertical legada). */
export const HERO_CTA_SECONDARY_CLASS =
  `${HERO_CTA_CLASS} min-h-[3.75rem] text-3xl shadow-[var(--shadow-elevation-2)] sm:min-h-16 sm:text-4xl`;

/** CTA "Baixe o App" — página vertical legada. */
export const HERO_CTA_APP_CLASS =
  `${HERO_CTA_CLASS} min-h-[4rem] text-4xl shadow-[var(--shadow-elevation-2)] sm:min-h-[4.5rem] sm:text-5xl`;
