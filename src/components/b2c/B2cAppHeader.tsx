"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SITE_NAME } from "@/lib/seo/site-config";
import { B2cLogoutButton } from "@/components/b2c/B2cLogoutButton";
import { cn } from "@/lib/utils";

/**
 * Branco com texto azul nos dois temas: a barra fica sobre a foto
 * e o token de card some no claro e no escuro.
 */
const BAR_PILL =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#1d6fb8]/25 bg-white px-4 text-sm font-semibold text-[#1d6fb8] shadow-[0_8px_22px_rgba(12,18,34,0.32)] hover:bg-white hover:text-[#1d6fb8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d6fb8]";

type Props = {
  signedIn: boolean;
  /** Mesma sessão também tem conta profissional. */
  showProfessionalSwitch?: boolean;
};

export function B2cAppHeader({ signedIn, showProfessionalSwitch = false }: Props) {
  const pathname = usePathname();
  const onMap = pathname === "/mapa-saude" || pathname.startsWith("/mapa-saude/");

  return (
    <header className="safe-area-pt sticky top-0 z-50 border-b border-border bg-card/95 backdrop-blur-md">
      <div
        className={cn(
          "mx-auto flex min-h-16 w-full max-w-7xl items-center gap-3 px-4",
          onMap ? "justify-center pr-16" : "justify-between",
        )}
      >
        {onMap ? null : (
          <Link
            href={signedIn ? "/mapa-saude" : "/"}
            className="shrink-0 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {SITE_NAME}
          </Link>
        )}
        <nav
          aria-label="Navegação do paciente"
          className="flex min-w-0 flex-wrap items-center justify-center gap-2"
        >
          <Link href="/" className={cn(BAR_PILL, "hidden sm:inline-flex")}>
            Início
          </Link>
          <Link href="/mapa-saude" className={BAR_PILL}>
            Mapa
          </Link>
          <Link href="/vitrine" className={BAR_PILL}>
            Vitrine
          </Link>
          {signedIn ? (
            <>
              {showProfessionalSwitch ? (
                <Link href="/login" className={BAR_PILL}>
                  Consultório
                </Link>
              ) : null}
              <B2cLogoutButton className={BAR_PILL} />
            </>
          ) : (
            <>
              <Link
                href="/cadastro-paciente?redirect=/mapa-saude"
                className={cn(BAR_PILL, "hidden sm:inline-flex")}
              >
                Criar conta
              </Link>
              <Link href="/paciente/login?redirect=/mapa-saude" className={BAR_PILL}>
                Entrar
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
