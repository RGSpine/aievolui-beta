import { createClient, type User } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

export type SupabaseAuthResult = {
  user: User | null;
  error: Error | null;
  /** true quando a sessão veio do header Authorization (app mobile) */
  fromBearer: boolean;
};

function getSupabasePublicConfig() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey =
    process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      "Supabase não configurado. Defina SUPABASE_URL e SUPABASE_ANON_KEY (ou NEXT_PUBLIC_*)."
    );
  }

  return { supabaseUrl, supabaseAnonKey };
}

/**
 * Resolve o usuário autenticado a partir de cookies (web) ou Bearer token (mobile).
 * Usar em API routes que precisam funcionar fora do browser.
 */
export async function getSupabaseUserFromRequest(
  request?: NextRequest
): Promise<SupabaseAuthResult> {
  const authHeader = request?.headers.get("authorization");
  const bearer =
    authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;

  const { supabaseUrl, supabaseAnonKey } = getSupabasePublicConfig();

  if (bearer) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await client.auth.getUser(bearer);
    return {
      user: data.user ?? null,
      error: error ?? null,
      fromBearer: true,
    };
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {
        // API route read-only; refresh via proxy/middleware no web
      },
    },
  });

  const { data, error } = await supabase.auth.getUser();
  return {
    user: data.user ?? null,
    error: error ?? null,
    fromBearer: false,
  };
}
