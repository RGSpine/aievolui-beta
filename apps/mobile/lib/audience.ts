import * as SecureStore from "expo-secure-store";
import { ApiClientError, fetchMe } from "@/lib/api-client";
import { API_BASE_URL } from "@/lib/config";
import { getAccessToken } from "@/lib/auth";

export type AppAudience = "patient" | "professional";

const AUDIENCE_KEY = "aievolui-preferred-audience";

export async function getPreferredAudience(): Promise<AppAudience | null> {
  const raw = await SecureStore.getItemAsync(AUDIENCE_KEY);
  if (raw === "patient" || raw === "professional") return raw;
  return null;
}

export async function setPreferredAudience(audience: AppAudience): Promise<void> {
  await SecureStore.setItemAsync(AUDIENCE_KEY, audience);
}

/**
 * Resolve audiência após login.
 * Preferência: GET /whoami (quando deployado). Fallback: GET /me = profissional;
 * se falhar e houver preferência paciente, usa paciente.
 */
export async function resolveAudience(
  preferred?: AppAudience | null,
): Promise<AppAudience> {
  const token = await getAccessToken();
  if (!token) {
    throw new ApiClientError("Sessão expirada. Faça login novamente.", "UNAUTHORIZED", 401);
  }

  const whoami = await fetch(`${API_BASE_URL}/whoami`, {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
  });

  if (whoami.ok) {
    const body = (await whoami.json().catch(() => null)) as
      | { ok: true; data: { audience: AppAudience } }
      | { ok: false }
      | null;
    if (body && "ok" in body && body.ok && body.data?.audience) {
      await setPreferredAudience(body.data.audience);
      return body.data.audience;
    }
  }

  // Produção ainda sem /whoami (HTML 404) — inferir via /me
  if (whoami.status === 404 || !whoami.headers.get("content-type")?.includes("json")) {
    try {
      await fetchMe();
      await setPreferredAudience("professional");
      return "professional";
    } catch {
      const fallback = preferred ?? (await getPreferredAudience()) ?? "professional";
      await setPreferredAudience(fallback);
      return fallback;
    }
  }

  if (whoami.status === 401) {
    throw new ApiClientError("Sessão expirada. Faça login novamente.", "UNAUTHORIZED", 401);
  }

  const preferredOrStored = preferred ?? (await getPreferredAudience());
  if (preferredOrStored) {
    await setPreferredAudience(preferredOrStored);
    return preferredOrStored;
  }

  throw new ApiClientError(
    `Erro HTTP ${whoami.status} ao identificar o tipo de conta.`,
    "INVALID_RESPONSE",
    whoami.status,
  );
}
