/** Configuração do app mobile — variáveis públicas (Supabase anon + API base). */

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://www.aievolui.com.br/api/v1";

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

export function appOrigin(): string {
  return API_BASE_URL.replace(/\/api\/v1\/?$/, "");
}

export function assertMobileEnv(): void {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
      "Defina EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY em apps/mobile/.env",
    );
  }
}
