import { createBrowserClient } from "@supabase/ssr";

/**
 * Cria um cliente Supabase para uso no cliente (browser)
 * Usa cookies (igual ao server) para que a sessão seja lida pelo servidor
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

  return createBrowserClient(supabaseUrl, supabaseKey);
}
