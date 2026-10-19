import type { ReactNode } from "react";

/**
 * Layout do Mapa de Saúde (dashboard B2C do paciente).
 * Independente do chrome clínico em `(b2b)/dashboard`.
 */
export default function MapaSaudeLayout({ children }: { children: ReactNode }) {
  return <div data-b2c-surface="mapa-saude">{children}</div>;
}
