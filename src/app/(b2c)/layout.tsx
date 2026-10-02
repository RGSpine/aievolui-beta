import type { ReactNode } from "react";
import Link from "next/link";
import { SITE_NAME } from "@/lib/seo/site-config";

/**
 * Shell B2C — vitrine do paciente.
 * Sem sidebar clínica, sem evolução/IA, sem chrome de `/dashboard`.
 */
export default function B2cLayout({ children }: { children: ReactNode }) {
  return (
    <div data-audience="b2c" className="min-h-screen bg-background text-foreground">
      <header className="safe-area-pt border-b border-border bg-card/90 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <Link
            href="/"
            className="text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {SITE_NAME}
          </Link>
          <div className="flex items-center gap-4">
            <Link
              href="/cadastro-paciente?redirect=/buscar"
              className="min-h-[2.75rem] inline-flex items-center text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Criar conta
            </Link>
            <Link
              href="/login?redirect=/buscar"
              className="min-h-[2.75rem] inline-flex items-center text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Entrar
            </Link>
          </div>
        </div>
      </header>
      <main className="px-4 py-6 safe-area-pb">{children}</main>
    </div>
  );
}
