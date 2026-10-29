import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen auth-transparent-bg">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(29,111,184,0.12),transparent_60%)]" />
      <div className="flex min-h-screen items-center justify-center px-4 py-12">
        {/* Cartão translúcido: a imagem de fundo (ex.: login) aparece por trás. */}
        <div className="relative w-full max-w-3xl rounded-2xl border border-border bg-card/90 p-8 shadow-[var(--shadow-elevation-3)] backdrop-blur-md">
          {children}
        </div>
      </div>
    </div>
  );
}
