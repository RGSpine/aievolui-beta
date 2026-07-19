import { createClient, type Session } from "@supabase/supabase-js";
import { registerMobileAccessSession, releaseMobileAccessSession } from "@/lib/access-session";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";
import { chunkedSecureStorage } from "@/lib/secure-storage-chunked";

const STORAGE_KEY = "aievolui-supabase-session";

let client: ReturnType<typeof createClient> | null = null;

export function getSupabase() {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: chunkedSecureStorage,
        storageKey: STORAGE_KEY,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}

export async function getAccessToken(): Promise<string | null> {
  const { data } = await getSupabase().auth.getSession();
  return data.session?.access_token ?? null;
}

export async function signIn(email: string, password: string) {
  const { data, error } = await getSupabase().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  await registerMobileAccessSession();
  return data.session;
}

export async function signOut() {
  const { clearIntraUserSession } = await import("@/lib/intra-user-session");
  await clearIntraUserSession().catch(() => undefined);
  await releaseMobileAccessSession();
  await getSupabase().auth.signOut();
}

export function onAuthStateChange(callback: (session: Session | null) => void) {
  const { data } = getSupabase().auth.onAuthStateChange((_event, session) => {
    callback(session);
  });
  return data.subscription;
}
