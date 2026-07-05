/** Classes compartilhadas dos CTAs do hero (server + client). */
export const HERO_CTA_CLASS =
  "flex w-full items-center justify-center rounded-md px-6 text-center font-semibold leading-tight shadow-xl transition-all hover:scale-[1.02] hover:shadow-2xl whitespace-normal";

/** CTAs principais do hero — login e cadastro (painel horizontal, mobile). */
export const HERO_CTA_PRIMARY_PANEL_CLASS =
  `${HERO_CTA_CLASS} min-h-[3.75rem] px-4 text-xl sm:min-h-[4.75rem] sm:px-7 sm:text-3xl md:min-h-[5rem] md:text-3xl lg:text-3xl`;

/** CTA "Fazer Login" — destaque moderado acima do primário do painel. */
export const HERO_CTA_LOGIN_PANEL_CLASS =
  `${HERO_CTA_CLASS} min-h-[4.5rem] px-4 text-3xl sm:min-h-[5.5rem] sm:px-7 sm:text-4xl md:min-h-[5.75rem] md:text-4xl lg:text-4xl`;

/** CTAs secundários do hero — planos e app (painel horizontal, mobile). */
export const HERO_CTA_SECONDARY_PANEL_CLASS =
  `${HERO_CTA_CLASS} min-h-[3rem] px-4 text-xl shadow-[var(--shadow-elevation-2)] sm:min-h-[3.75rem] sm:px-7 sm:text-3xl md:min-h-[4rem] md:text-3xl lg:text-3xl`;

/** CTAs principais do hero — login e cadastro (página vertical legada). */
export const HERO_CTA_PRIMARY_CLASS =
  `${HERO_CTA_CLASS} min-h-[5.25rem] text-3xl sm:min-h-[5.75rem] sm:px-8 sm:text-4xl`;

/** CTA "Fazer Login" — destaque moderado acima do primário legado. */
export const HERO_CTA_LOGIN_CLASS =
  `${HERO_CTA_CLASS} min-h-[5.5rem] text-4xl sm:min-h-[6.25rem] sm:px-8 sm:text-5xl`;

/** CTAs secundários do hero — planos e app (página vertical legada). */
export const HERO_CTA_SECONDARY_CLASS =
  `${HERO_CTA_CLASS} min-h-[3.75rem] text-3xl shadow-[var(--shadow-elevation-2)] sm:min-h-16 sm:text-4xl`;
