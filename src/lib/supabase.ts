import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/**
 * Cria um cliente Supabase para uso em Server Components/Actions
 * Usa cookies para manter a sessão do usuário
 * NOTA: Esta função é async por causa do Next.js 15+ onde cookies() retorna Promise
 */
export async function createSupabaseServerClient() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error(
      `Supabase não configurado. Variáveis faltando.\n` +
      `Adicione SUPABASE_URL e SUPABASE_ANON_KEY no .env`
    );
  }

  // Next.js 15+: cookies() retorna Promise
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      get(name: string) {
        return cookieStore.get(name)?.value;
      },
      set(name: string, value: string, options: CookieOptions) {
        try {
          cookieStore.set({ name, value, ...options });
        } catch (error) {
          // O método `set` é chamado do Server Component.
          // Isso pode ser ignorado se você tiver proxy atualizando sessões.
        }
      },
      remove(name: string, options: CookieOptions) {
        try {
          cookieStore.set({ name, value: "", ...options });
        } catch (error) {
          // O método `remove` é chamado do Server Component.
        }
      },
    },
  });
}

/**
 * Cria um cliente Supabase ADMIN para operações privilegiadas
 * (criar/deletar usuários, etc.) - NÃO usa cookies
 */
export function createSupabaseAdminClient() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      `Supabase Admin não configurado.\n` +
      `Adicione SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env`
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Cria um cliente Supabase para uso no cliente (browser)
 * Usa NEXT_PUBLIC_SUPABASE_ANON_KEY para operações do lado do cliente
 */
export function createSupabaseBrowserClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      `Supabase não configurado no cliente. Variáveis necessárias:
      - NEXT_PUBLIC_SUPABASE_URL
      - NEXT_PUBLIC_SUPABASE_ANON_KEY
      
      Verifique seu arquivo .env`
    );
  }

  return createClient(supabaseUrl, supabaseKey);
}
