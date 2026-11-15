import * as SecureStore from "expo-secure-store";
import { ApiClientError, fetchMe } from "@/lib/api-client";
import { API_BASE_URL } from "@/lib/config";
import { getAccessToken } from "@/lib/auth";

export type AppAudience = "patient" | "professional";

export type WhoamiResult = {
  audience: AppAudience;
  canBePatient: boolean;
  payingProfessional: boolean;
};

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
 * Pergunta ao backend qual lado usar. `intent` = escolha do gateway.
 * Requests são read-only: `/whoami` não cria ficha de paciente.
 */
export async function fetchWhoami(
  intent?: AppAudience | null,
): Promise<WhoamiResult> {
  const token = await getAccessToken();
  if (!token) {
    throw new ApiClientError("Sessão expirada. Faça login novamente.", "UNAUTHORIZED", 401);
  }
  const qs = intent ? `?intent=${intent}` : "";
  const res = await fetch(`${API_BASE_URL}/whoami${qs}`, {
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
  });
  const isJson = Boolean(res.headers.get("content-type")?.includes("json"));
  if (res.status === 401) {
    throw new ApiClientError("Sessão expirada. Faça login novamente.", "UNAUTHORIZED", 401);
  }
  if (res.ok && isJson) {
    const body = (await res.json().catch(() => null)) as {
      ok?: boolean;
      data?: Partial<WhoamiResult>;
    } | null;
    if (body?.ok && body.data?.audience) {
      return {
        audience: body.data.audience,
        canBePatient: Boolean(body.data.canBePatient),
        payingProfessional: Boolean(body.data.payingProfessional),
      };
    }
  }
  // /whoami ausente (deploy antigo): /me só prova conta profissional (read-only).
  try {
    await fetchMe();
    return { audience: "professional", canBePatient: true, payingProfessional: true };
  } catch {
    return {
      audience: intent ?? (await getPreferredAudience()) ?? "professional",
      canBePatient: true,
      payingProfessional: false,
    };
  }
}

/** Resolve audiência após login; guarda a decisão para o arranque seguinte. */
export async function resolveAudience(
  intent?: AppAudience | null,
): Promise<AppAudience> {
  const who = await fetchWhoami(intent);
  const audience = who.audience;
  await setPreferredAudience(audience);
  return audience;
}
