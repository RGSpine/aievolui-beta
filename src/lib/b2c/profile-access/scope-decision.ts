/**
 * Decisão pura do guard de escopo do perfil (testável sem Prisma/server-only).
 *
 * Recebe o escopo pedido, o acesso resolvido no perfil efetivo e o escopo
 * disponível, e devolve se a ação pode seguir. Centraliza a regra para que
 * `requireB2cPatientContext` e `requirePatientApi` não divirjam.
 */
import type { ProfileScope } from "./schemas";

export type ScopeDecision =
  | { ok: true }
  | { ok: false; error: string; status: 403 };

export function decideProfileScope(
  requested: ProfileScope | undefined,
  access: { scopes: readonly ProfileScope[] } | null,
): ScopeDecision {
  // Sem escopo pedido (ou só VIEW, que é implícito), basta ter acesso.
  if (!requested || requested === "VIEW") {
    if (!access) {
      return {
        ok: false,
        error: "Você não tem acesso a este perfil.",
        status: 403,
      };
    }
    return { ok: true };
  }

  if (!access) {
    return {
      ok: false,
      error: "Você não tem acesso a este perfil.",
      status: 403,
    };
  }

  if (!access.scopes.includes(requested)) {
    return {
      ok: false,
      error: "Seu papel neste perfil não permite esta ação.",
      status: 403,
    };
  }

  return { ok: true };
}
