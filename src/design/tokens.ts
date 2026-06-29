/**
 * Clinical Calm — tokens JS (web + mobile)
 * Fonte única de verdade para cores e raios compartilhados.
 */

export const clinicalCalmColors = {
  light: {
    background: "#f8fafc",
    foreground: "#0f172a",
    card: "#ffffff",
    primary: "#1d6fb8",
    primaryForeground: "#ffffff",
    secondary: "#e2e8f0",
    accent: "#0d9488",
    muted: "#f1f5f9",
    mutedForeground: "#64748b",
    border: "#e2e8f0",
    success: "#059669",
    warning: "#d97706",
    destructive: "#dc2626",
    clinical: "#0d9488",
  },
  dark: {
    background: "#0c1222",
    foreground: "#f1f5f9",
    card: "#111827",
    primary: "#3b82f6",
    primaryForeground: "#ffffff",
    secondary: "#1e293b",
    accent: "#14b8a6",
    muted: "#1e293b",
    mutedForeground: "#94a3b8",
    border: "#334155",
    success: "#10b981",
    warning: "#f59e0b",
    destructive: "#ef4444",
    clinical: "#14b8a6",
  },
} as const;

export const clinicalCalmRadius = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  full: 9999,
} as const;

export const clinicalCalmTouch = {
  minSizePx: 44,
} as const;

export type ClinicalCalmThemeMode = "light" | "dark" | "system" | "auto";

/** Horário clínico BRT: light 7h–19h */
export function isClinicalDaylightHour(date = new Date()): boolean {
  const hour = Number(
    date.toLocaleString("en-US", {
      timeZone: "America/Sao_Paulo",
      hour: "numeric",
      hour12: false,
    }),
  );
  return hour >= 7 && hour < 19;
}

export function resolveClinicalDark(
  theme: ClinicalCalmThemeMode,
  prefersDark: boolean,
): boolean {
  if (theme === "light") return false;
  if (theme === "dark") return true;
  if (theme === "auto") return !isClinicalDaylightHour();
  return prefersDark;
}
