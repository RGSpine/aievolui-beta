import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { mergeAuthCookieOptions } from "@/lib/auth/cookie-options";
import { PAID_ACCESS_COOKIE } from "@/lib/subscription-access";
import { INTRA_USER_COOKIE } from "@/lib/intra-user/constants";
import { APP_AREA_COOKIE } from "@/lib/auth/app-area";
import { B2C_ACTIVE_PROFILE_COOKIE } from "@/lib/b2c/active-profile";

/** `signOut` não pode pendurar o Logout no PWA quando a rede oscila. */
const SIGNOUT_TIMEOUT_MS = 5000;

/**
 * Logout à prova de falha (navegador e PWA).
 *
 * O cliente chama esta rota em vez da Server Action: a resposta já leva todos os
 * cookies de sessão expirados, então o usuário sai mesmo se o Supabase falhar ou
 * se não houver sessão (era o 403 "session_not_found" que quebrava o logout).
 * O proxy ignora `/api/auth/logout` (ver `session-mutation-paths`), então
 * nenhum `getUser()` posterior tem chance de recriar a sessão.
 */
export async function POST(request: NextRequest) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

  // Revoga a sessão deste dispositivo quando possível (best-effort).
  if (supabaseUrl && supabaseAnonKey) {
    try {
      const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
        cookieOptions: mergeAuthCookieOptions(),
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll() {
            // A limpeza é feita abaixo; nada a persistir aqui.
          },
        },
      });
      await Promise.race([
        supabase.auth.signOut({ scope: "local" }),
        new Promise((resolve) => setTimeout(resolve, SIGNOUT_TIMEOUT_MS)),
      ]);
    } catch (error) {
      console.warn("[api/auth/logout] signOut ignorado:", error);
    }
  }

  const response = NextResponse.json({ ok: true });
  const expired = {
    ...mergeAuthCookieOptions(),
    httpOnly: true,
    maxAge: 0,
  };

  // 1) Cookies de auth do Supabase (inclusive chunks `.0/.1` do @supabase/ssr).
  for (const cookie of request.cookies.getAll()) {
    if (cookie.name.startsWith("sb-") && cookie.name.includes("auth-token")) {
      response.cookies.set(cookie.name, "", expired);
    }
  }

  // 2) Cookies auxiliares que carregam contexto de sessão.
  response.cookies.set(PAID_ACCESS_COOKIE, "", expired);
  response.cookies.set(INTRA_USER_COOKIE, "", expired);
  response.cookies.set(APP_AREA_COOKIE, "", expired);
  response.cookies.set(B2C_ACTIVE_PROFILE_COOKIE, "", expired);

  response.headers.set("Cache-Control", "no-store, max-age=0");
  return response;
}
