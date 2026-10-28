import type { CookieOptions } from "@supabase/ssr";

/**
 * O cookie do Supabase herda o expires_in do access token (~1 h).
 * No PWA (iOS e Android) isso apaga o refresh token quando o app fecha.
 * 400 dias é o teto do Chrome; o logout voluntário continua com maxAge 0.
 */
export const AUTH_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 400;

/** Opções compatíveis com Safari iOS (Secure + SameSite=Lax + Path=/). */
export function supabaseAuthCookieOptions(
  overrides?: Partial<CookieOptions>,
): CookieOptions {
  const secure =
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL_ENV === "production" ||
    process.env.VERCEL_ENV === "preview";

  return {
    path: "/",
    sameSite: "lax",
    secure,
    maxAge: AUTH_COOKIE_MAX_AGE_SEC,
    ...overrides,
  };
}

/** Mescla options do Supabase com defaults Safari-safe (não remove httpOnly). */
export function mergeAuthCookieOptions(
  options?: Partial<CookieOptions>,
): CookieOptions {
  const requested = options?.maxAge;
  const maxAge = requested === 0 ? 0 : AUTH_COOKIE_MAX_AGE_SEC;

  return {
    ...supabaseAuthCookieOptions(),
    ...options,
    path: options?.path ?? "/",
    sameSite: options?.sameSite ?? "lax",
    secure:
      options?.secure ??
      (process.env.NODE_ENV === "production" ||
        process.env.VERCEL_ENV === "production" ||
        process.env.VERCEL_ENV === "preview"),
    maxAge,
  };
}
