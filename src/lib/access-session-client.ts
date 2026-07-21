import { getOrCreateDeviceId } from "@/lib/device-id-client";

const ACCESS_SESSION_FETCH_MS = 8_000;

function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  ms: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(input, { ...init, signal: controller.signal }).finally(() =>
    clearTimeout(timer),
  );
}

export async function claimAccessSessionClient(): Promise<boolean> {
  const deviceId = getOrCreateDeviceId();
  if (!deviceId) return false;
  try {
    const res = await fetchWithTimeout(
      "/api/access-session",
      {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId, platform: "web", claim: true }),
      },
      ACCESS_SESSION_FETCH_MS,
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function releaseAccessSessionClient(): Promise<void> {
  const deviceId = getOrCreateDeviceId();
  if (!deviceId) return;
  try {
    await fetchWithTimeout(
      "/api/access-session",
      {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId }),
      },
      ACCESS_SESSION_FETCH_MS,
    );
  } catch {
    // não bloqueia logout
  }
}
