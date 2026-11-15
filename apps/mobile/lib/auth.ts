import { createClient, type Session } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";
import { chunkedSecureStorage } from "@/lib/secure-storage-chunked";

WebBrowser.maybeCompleteAuthSession();

const STORAGE_KEY = "aievolui-supabase-session";

let client: ReturnType<typeof createClient> | null = null;

/** Deep link de retorno OAuth (`aievolui://auth/callback` em build nativo). */
export function getAuthRedirectUrl(): string {
  return Linking.createURL("auth/callback");
}

function parseOAuthParams(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const parsed = Linking.parse(url);
  for (const [key, value] of Object.entries(parsed.queryParams ?? {})) {
    if (typeof value === "string") out[key] = value;
  }
  const hashIdx = url.indexOf("#");
  if (hashIdx >= 0) {
    for (const part of url.slice(hashIdx + 1).split("&")) {
      const eq = part.indexOf("=");
      if (eq <= 0) continue;
      const key = decodeURIComponent(part.slice(0, eq));
      const value = decodeURIComponent(part.slice(eq + 1));
      out[key] = value;
    }
  }
  return out;
}

/** Completa sessão a partir do URL de retorno do Google/Supabase. */
export async function completeOAuthFromUrl(url: string): Promise<Session> {
  const supabase = getSupabase();
  const params = parseOAuthParams(url);
  if (params.error) {
    throw new Error(params.error_description ?? params.error);
  }
  if (params.code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(params.code);
    if (error || !data.session) {
      throw error ?? new Error("Falha ao concluir sessão Google.");
    }
    return data.session;
  }
  if (params.access_token && params.refresh_token) {
    const { data, error } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    if (error || !data.session) {
      throw error ?? new Error("Falha ao gravar sessão Google.");
    }
    return data.session;
  }
  throw new Error("Resposta OAuth sem código ou tokens. Confirme o redirect no Supabase.");
}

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

/** Margem para renovar o JWT antes do vencimento (segundos). */
const REFRESH_SKEW_SECONDS = 60;

/**
 * Devolve access_token fresco: se a sessão está perto de expirar,
 * força `refreshSession` (SecureStore + autoRefresh do client).
 */
export async function getAccessToken(): Promise<string | null> {
  const supabase = getSupabase();
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session?.access_token) return null;

  const expiresAt = session.expires_at ?? 0;
  const nowSec = Math.floor(Date.now() / 1000);
  if (expiresAt > 0 && expiresAt - nowSec > REFRESH_SKEW_SECONDS) {
    return session.access_token;
  }

  const refreshed = await supabase.auth.refreshSession();
  if (refreshed.error || !refreshed.data.session?.access_token) {
    return session.access_token;
  }
  return refreshed.data.session.access_token;
}

/** Força renovação do refresh_token (ex.: retry após 401). */
export async function forceRefreshAccessToken(): Promise<string | null> {
  const { data, error } = await getSupabase().auth.refreshSession();
  if (error || !data.session?.access_token) return null;
  return data.session.access_token;
}

export async function signIn(email: string, password: string) {
  const { data, error } = await getSupabase().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  return data.session;
}

/**
 * Login Google via browser in-app (PKCE).
 * Exige redirect `aievolui://auth/callback` (e URL do Expo Go em dev) no Supabase Auth.
 */
export async function signInWithGoogle(): Promise<Session> {
  const supabase = getSupabase();
  const redirectTo = getAuthRedirectUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: {
        access_type: "offline",
        prompt: "select_account",
      },
    },
  });
  if (error || !data.url) {
    throw error ?? new Error("Não foi possível iniciar autenticação com Google.");
  }

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success" || !("url" in result) || !result.url) {
    throw new Error("Login Google cancelado.");
  }
  return completeOAuthFromUrl(result.url);
}

/** Envia o e-mail de recuperação de senha (o link volta ao app). */
export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await getSupabase().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: getAuthRedirectUrl(),
  });
  if (error) throw error;
}

export async function signOut() {
  const { clearIntraUserSession } = await import("@/lib/intra-user-session");
  const { clearHealthProfileId } = await import("@/lib/health-profile");
  const { releaseMobileAccessSession } = await import("@/lib/access-session");
  await clearIntraUserSession().catch(() => undefined);
  await clearHealthProfileId().catch(() => undefined);
  await releaseMobileAccessSession();
  await getSupabase().auth.signOut();
}

export function onAuthStateChange(callback: (session: Session | null) => void) {
  const { data } = getSupabase().auth.onAuthStateChange((_event, session) => {
    callback(session);
  });
  return data.subscription;
}
