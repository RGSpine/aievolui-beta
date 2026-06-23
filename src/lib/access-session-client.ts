import { getOrCreateDeviceId } from "@/lib/device-id-client";

export async function releaseAccessSessionClient(): Promise<void> {
  const deviceId = getOrCreateDeviceId();
  if (!deviceId) return;
  try {
    await fetch("/api/access-session", {
      method: "DELETE",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId }),
    });
  } catch {
    // não bloqueia logout
  }
}
