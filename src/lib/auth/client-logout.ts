import { releaseAccessSessionClient } from "@/lib/access-session-client";

/** Logout não pode pendurar o usuário num spinner infinito no PWA. */
const LOGOUT_FETCH_MS = 15_000;

/**
 * Encerra a sessão de forma resiliente (navegador e PWA).
 *
 * 1. Libera o slot de acesso (best-effort, com timeout).
 * 2. Chama `/api/auth/logout`, que expira todos os cookies na resposta.
 * 3. Se a rota falhar, cai na Server Action `logoutAction` como rede de segurança.
 *
 * Nunca lança: o chamador só precisa navegar para a tela de login.
 */
export async function performClientLogout(): Promise<{ ok: boolean }> {
  try {
    await Promise.race([
      releaseAccessSessionClient(),
      new Promise((resolve) => setTimeout(resolve, LOGOUT_FETCH_MS)),
    ]);
  } catch {
    // não bloqueia o logout
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LOGOUT_FETCH_MS);
    const res = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    if (res.ok) return { ok: true };
  } catch {
    // cai no fallback abaixo
  }

  try {
    const { logoutAction } = await import("@/app/actions/auth");
    const result = await logoutAction();
    return { ok: result.success };
  } catch {
    return { ok: false };
  }
}
