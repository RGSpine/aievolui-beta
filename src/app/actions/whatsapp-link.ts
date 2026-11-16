"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import {
  buildWhatsappLink,
  createWhatsappLinkCode,
  getWhatsappIdentityForUser,
  revokeWhatsappIdentity,
} from "@/lib/channels/whatsapp/link";

/**
 * Vínculo do WhatsApp com a conta logada (Onda 2).
 * Cadastro continua no app: aqui só geramos o código curto que a pessoa
 * envia (`vincular ABCD-1234`) para o número da AI.Evolui.
 */

async function requireAuthUser(): Promise<
  { ok: true; id: string; email: string } | { ok: false; error: string }
> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) {
    return { ok: false, error: "Entre na sua conta para vincular o WhatsApp." };
  }
  return { ok: true, id: user.id, email: user.email };
}

export async function generateWhatsappLinkCode(
  raw?: unknown,
): Promise<
  | { success: true; code: string; expiresAt: string; waLink: string | null }
  | { success: false; error: string }
> {
  const auth = await requireAuthUser();
  if (!auth.ok) return { success: false, error: auth.error };

  const role =
    typeof raw === "object" && raw && "role" in raw && (raw as { role?: unknown }).role === "pro"
      ? "pro"
      : "family";

  const result = await createWhatsappLinkCode({
    authUserId: auth.id,
    email: auth.email,
    role,
  });
  if (!result.success) return result;

  revalidatePath("/mapa-saude/whatsapp");
  return {
    success: true,
    code: result.code,
    expiresAt: result.expiresAt,
    waLink: result.waLink ?? buildWhatsappLink(`vincular ${result.code}`),
  };
}

export async function getWhatsappLinkStatus(): Promise<
  | { success: true; linked: false }
  | { success: true; linked: true; phoneE164: string; linkedAt: string | null; role: string }
  | { success: false; error: string }
> {
  const auth = await requireAuthUser();
  if (!auth.ok) return { success: false, error: auth.error };

  const identity = await getWhatsappIdentityForUser(auth.id);
  if (!identity) return { success: true, linked: false };

  // Nunca devolve o número inteiro no browser; mostra só o final.
  const masked = `•••••${identity.phoneE164.slice(-4)}`;
  return {
    success: true,
    linked: true,
    phoneE164: masked,
    linkedAt: identity.linkedAt?.toISOString() ?? null,
    role: identity.role,
  };
}

export async function unlinkWhatsapp(): Promise<
  { success: true } | { success: false; error: string }
> {
  const auth = await requireAuthUser();
  if (!auth.ok) return { success: false, error: auth.error };

  await revokeWhatsappIdentity(auth.id);
  revalidatePath("/mapa-saude/whatsapp");
  return { success: true };
}
