import type { ReactNode } from "react";

/** Shell alinhado ao layout de auth do profissional (azul/branco). */
export default function PacienteLoginLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen bg-background">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(29,111,184,0.12),transparent_60%)]" />
      <div className="flex min-h-screen items-center justify-center px-4 py-12 safe-area-pt safe-area-pb">
        <div className="relative w-full max-w-3xl rounded-2xl border border-border bg-card/90 p-8 shadow-[var(--shadow-elevation-3)]">
          {children}
        </div>
      </div>
    </div>
  );
}
