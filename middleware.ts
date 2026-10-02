/**
 * Next.js Middleware — ponto de entrada obrigatório para o framework.
 *
 * A lógica completa (proteção B2B, vitrine B2C pública, refresh de
 * sessão Supabase, rate limit Edge e redirecionamentos) está em proxy.ts.
 *
 * O objeto `config` deve ser declarado e exportado **neste arquivo** (não
 * reexportado de outro módulo), para o Next.js/Turbopack analisá-lo em build time.
 * Ver: https://nextjs.org/docs/app/api-reference/file-conventions/middleware
 */
import { proxy } from "./proxy";

export { proxy as middleware };

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|monitoring|sw.js|manifest.webmanifest|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest)$).*)",
  ],
};
