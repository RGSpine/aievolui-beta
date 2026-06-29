/**
 * Clinical Calm — tokens mobile (espelha src/design/tokens.ts)
 * Mantido em sync manual; evita import cross-workspace no Metro.
 */

export const clinicalCalmColors = {
  light: {
    background: "#f8fafc",
    foreground: "#0f172a",
    card: "#ffffff",
    primary: "#1d6fb8",
    primaryForeground: "#ffffff",
    mutedForeground: "#64748b",
    border: "#e2e8f0",
    success: "#059669",
    warning: "#d97706",
    destructive: "#ef4444",
    clinical: "#0d9488",
  },
  dark: {
    background: "#0c1222",
    foreground: "#f1f5f9",
    card: "#111827",
    primary: "#3b82f6",
    primaryForeground: "#ffffff",
    mutedForeground: "#94a3b8",
    border: "#334155",
    success: "#10b981",
    warning: "#f59e0b",
    destructive: "#ef4444",
    clinical: "#14b8a6",
  },
} as const;

export const clinicalCalmTouch = { minSizePx: 44 } as const;

/**
 * Tema estático (dark) — mantido para compatibilidade retroativa.
 * Prefira `useMobileTheme()` para respeitar claro/escuro do sistema.
 */
export const mobileTheme = clinicalCalmColors.dark;
