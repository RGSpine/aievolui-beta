import { API_BASE_URL } from "@/lib/config";
import { getAccessToken } from "@/lib/auth";
import { getOrCreateDeviceId } from "@/lib/device-id";

function appOriginFromApiBase(): string {
  return API_BASE_URL.replace(/\/api\/v1\/?$/, "");
}

export async function registerMobileAccessSession(): Promise<void> {
  const token = await getAccessToken();
  if (!token) return;

  const deviceId = await getOrCreateDeviceId();
  const res = await fetch(`${appOriginFromApiBase()}/api/access-session`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ deviceId, platform: "mobile", claim: true }),
  });

  if (res.status === 409) {
    const data = await res.json().catch(() => ({}));
    throw new Error(
      typeof data.error === "string"
        ? data.error
        : "Limite de acessos simultâneos atingido para este plano.",
    );
  }

  if (!res.ok) {
    throw new Error("Não foi possível registrar o acesso deste dispositivo.");
  }
}

export async function releaseMobileAccessSession(): Promise<void> {
  const token = await getAccessToken();
  const deviceId = await getOrCreateDeviceId().catch(() => null);
  if (!token || !deviceId) return;

  await fetch(`${appOriginFromApiBase()}/api/access-session`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ deviceId }),
  }).catch(() => undefined);
}

export async function getDeviceIdHeader(): Promise<Record<string, string>> {
  const deviceId = await getOrCreateDeviceId();
  return { "x-device-id": deviceId };
}
