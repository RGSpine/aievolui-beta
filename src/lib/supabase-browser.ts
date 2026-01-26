import { createClient } from "@supabase/supabase-js";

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
