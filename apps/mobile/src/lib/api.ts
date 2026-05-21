import { Session } from "@supabase/supabase-js";

const apiBase = (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");

export function isApiConfigured(): boolean {
  return Boolean(apiBase);
}

export type MobileSessionUser = {
  id: string;
  email: string;
  name: string | null;
  profession: string | null;
  plan: string;
  role: string;
};

export type MobileSessionResponse = {
  ok: boolean;
  authUserId: string;
  user: MobileSessionUser;
};

export async function fetchMobileSession(
  session: Session
): Promise<MobileSessionResponse> {
  if (!apiBase) {
    throw new Error("EXPO_PUBLIC_API_URL não configurada.");
  }

  const res = await fetch(`${apiBase}/api/mobile/session`, {
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      Accept: "application/json",
    },
  });

  const body = (await res.json()) as MobileSessionResponse & { error?: string };

  if (!res.ok) {
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }

  return body;
}
