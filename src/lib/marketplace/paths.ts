/** Rotas B2C públicas (vitrine + cadastro do paciente). Sem sessão no Edge. */
export const B2C_PUBLIC_PATHS = ["/buscar", "/cadastro-paciente"] as const;

/** Rotas B2C que exigem login do paciente. */
export const B2C_AUTH_PATHS = ["/reservar"] as const;

/** Reserva temporária até confirmação/pagamento. */
export const SLOT_HOLD_MINUTES = 10;

function matchesPathPrefix(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}

export function isB2cPublicPath(pathname: string): boolean {
  return B2C_PUBLIC_PATHS.some((path) => matchesPathPrefix(pathname, path));
}

export function isB2cAuthPath(pathname: string): boolean {
  return B2C_AUTH_PATHS.some((path) => matchesPathPrefix(pathname, path));
}

export function isB2bProtectedPath(pathname: string): boolean {
  return pathname.startsWith("/dashboard") || pathname.startsWith("/admin");
}

function isMarketplaceAudiencePath(pathname: string): boolean {
  return isB2cPublicPath(pathname) || isB2cAuthPath(pathname);
}

/** Evita open redirect: só path interno, sem protocol-relative. */
export function safeMarketplaceRedirect(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const path = raw.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) {
    return null;
  }
  const pathname = path.split("?")[0] ?? path;
  if (isMarketplaceAudiencePath(pathname)) return path;
  return null;
}
