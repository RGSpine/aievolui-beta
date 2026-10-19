import type { ReactNode } from "react";
import Link from "next/link";
import { SITE_NAME } from "@/lib/seo/site-config";
import { getB2cAuthUser } from "@/lib/b2c/patient-session";
import { B2cLogoutButton } from "@/components/b2c/B2cLogoutButton";

/**
 * Shell B2C — Mapa de Saúde + vitrine do paciente.
 * Sem sidebar clínica, sem evolução/IA, sem chrome de `/dashboard` (B2B).
 */
export default async function B2cLayout({ children }: { children: ReactNode }) {
  const authUser = await getB2cAuthUser();
  const signedIn = Boolean(authUser);

  return (
    <div data-audience="b2c" className="min-h-screen bg-background text-foreground">
      <header className="safe-area-pt border-b border-border bg-card/90 backdrop-blur-sm">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 px-4">
          <Link
            href={signedIn ? "/mapa-saude" : "/"}
            className="shrink-0 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {SITE_NAME}
          </Link>
          <nav
            aria-label="Navegação do paciente"
            className="flex min-w-0 items-center gap-2 sm:gap-4"
          >
            <Link
              href="/"
              className="min-h-[2.75rem] hidden items-center text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
            >
              Início
            </Link>
            <Link
              href="/mapa-saude"
              className="min-h-[2.75rem] inline-flex items-center text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Mapa
            </Link>
            <Link
              href="/vitrine"
              className="min-h-[2.75rem] inline-flex items-center text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Vitrine
            </Link>
            {signedIn ? (
              <>
                <span className="hidden truncate text-sm text-muted-foreground sm:inline max-w-[8rem]">
                  {authUser?.email ?? "Conta"}
                </span>
                <B2cLogoutButton />
              </>
            ) : (
              <>
                <Link
                  href="/cadastro-paciente?redirect=/mapa-saude"
                  className="min-h-[2.75rem] hidden items-center text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
                >
                  Criar conta
                </Link>
                <Link
                  href="/paciente/login?redirect=/mapa-saude"
                  className="min-h-[2.75rem] inline-flex items-center text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Entrar
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="px-4 py-6 safe-area-pb">{children}</main>
    </div>
  );
}
