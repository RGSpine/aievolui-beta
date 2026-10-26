import { createSupabaseAdminClient } from "@/lib/supabase-server";
import { isUnconfirmedEmailError } from "@/lib/auth/email-confirmation";

type SignInResult<T> = {
  data: T;
  error: { message?: string } | null;
};

/**
 * Confirma o e-mail no Auth sem enviar mensagem.
 * Usado no cadastro e no login do paciente: a conta entra na hora.
 */
export async function confirmAuthUserEmail(email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;

  try {
    const userId = await findAuthUserIdByEmail(normalized);
    if (!userId) return false;
    const admin = createSupabaseAdminClient();
    const updated = await admin.auth.admin.updateUserById(userId, {
      email_confirm: true,
    });
    return !updated.error;
  } catch (error) {
    console.warn("[auth] Não foi possível confirmar o e-mail automaticamente.", error);
    return false;
  }
}

/**
 * Se a senha está correta e só falta a confirmação, confirma e tenta de novo.
 */
export async function signInConfirmingEmail<T>(
  email: string,
  signIn: () => Promise<SignInResult<T>>,
): Promise<SignInResult<T>> {
  const first = await signIn();
  if (!first.error || !isUnconfirmedEmailError(first.error.message ?? "")) {
    return first;
  }
  const confirmed = await confirmAuthUserEmail(email);
  if (!confirmed) return first;
  return signIn();
}

async function findAuthUserIdByEmail(email: string): Promise<string | null> {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) return null;

  const endpoint = new URL("/auth/v1/admin/users", supabaseUrl);
  endpoint.searchParams.set("filter", email);
  endpoint.searchParams.set("page", "1");
  endpoint.searchParams.set("per_page", "20");

  const response = await fetch(endpoint, {
    headers: {
      Authorization: `Bearer ${serviceRoleKey}`,
      apikey: serviceRoleKey,
    },
    cache: "no-store",
  });
  if (!response.ok) return null;

  const body = (await response.json()) as {
    users?: Array<{ id?: string; email?: string | null }>;
  };
  const match = body.users?.find((user) => user.email?.toLowerCase() === email);
  return match?.id ?? null;
}
