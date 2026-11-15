/**
 * Após login (Server Action ou API), confirma que os cookies httpOnly
 * já estão visíveis no browser — crítico no Safari iOS.
 *
 * Estratégia em duas camadas, para não somar latência desnecessária:
 *
 * 1. Rápido (local, sem rede): se os cookies de sessão do Supabase já estão
 *    presentes em `document.cookie`, a sessão foi gravada pelo `Set-Cookie`
 *    da própria requisição de login. Retorna imediatamente.
 * 2. Confirmação remota: só quando o cookie ainda não apareceu (cenários de
 *    Safari iOS / in-app browser que aplicam cookies com atraso). Nesse caso
 *    chama `POST /api/auth/refresh` com backoff curto.
 *
 * Antes esta função sempre começava pela chamada remota (um `getUser()` na
 * Supabase por tentativa, até 8 vezes), o que dominava o tempo total de login.
 */

/** Cookies do Supabase (SSR) que carregam a sessão: `sb-<ref>-auth-token...`. */
function hasSupabaseSessionCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie
    .split(";")
    .some((part) => {
      const name = part.split("=")[0]?.trim() ?? "";
      return name.startsWith("sb-") && name.includes("-auth-token");
    });
}

/** Confirmação remota, reservada a navegadores que atrasam o `Set-Cookie`. */
async function confirmSessionRemotely(maxAttempts: number, baseDelayMs: number): Promise<boolean> {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const res = await fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (res.ok) {
        const body = (await res.json().catch(() => null)) as { ok?: boolean } | null;
        if (body?.ok !== false) return true;
      }
    } catch {
      // tenta de novo
    }
    // Backoff curto: 100ms, 200ms, 300ms... (antes 150ms * (i + 1), até 5,4s).
    await new Promise((r) => setTimeout(r, baseDelayMs + i * 100));
  }
  return false;
}

export async function waitForAuthSession(options?: {
  maxAttempts?: number;
  baseDelayMs?: number;
}): Promise<boolean> {
  const maxAttempts = options?.maxAttempts ?? 4;
  const baseDelayMs = options?.baseDelayMs ?? 100;

  // Caminho rápido: o login já gravou o cookie de sessão no browser.
  if (hasSupabaseSessionCookie()) return true;

  return confirmSessionRemotely(maxAttempts, baseDelayMs);
}

/** Navegação full-page estável no iOS (replace + fallback). */
export function hardNavigate(url: string): void {
  try {
    window.location.replace(url);
  } catch {
    window.location.href = url;
  }
  window.setTimeout(() => {
    if (typeof window !== "undefined" && !window.location.href.includes(url.split("?")[0]!)) {
      window.location.href = url;
    }
  }, 1200);
}
