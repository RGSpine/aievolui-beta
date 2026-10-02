"use server";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { enforceRateLimit, SIGNUP_RATE_LIMIT } from "@/lib/rate-limit";
import { firstZodError } from "@/lib/marketplace/schemas";
import { safeMarketplaceRedirect } from "@/lib/marketplace/paths";

const registerPatientSchema = z.object({
  name: z
    .string({ error: "Informe seu nome." })
    .trim()
    .min(2, "Informe seu nome.")
    .max(200, "Nome muito longo."),
  email: z
    .string({ error: "Informe um e-mail válido." })
    .trim()
    .email("Informe um e-mail válido.")
    .max(320),
  password: z
    .string({ error: "Informe a senha." })
    .min(6, "A senha deve ter pelo menos 6 caracteres.")
    .max(200),
  redirect: z.string().optional(),
});

export type RegisterMarketplacePatientResult =
  | { success: true; redirectTo: string; needsEmailConfirmation: boolean }
  | { success: false; error: string };

export async function registerMarketplacePatient(
  raw: unknown,
): Promise<RegisterMarketplacePatientResult> {
  const parsed = registerPatientSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }

  const email = parsed.data.email.toLowerCase();
  const rl = await enforceRateLimit(`marketplace-signup:${email}`, SIGNUP_RATE_LIMIT);
  if (!rl.allowed) {
    return { success: false, error: `Muitas tentativas. Tente em ${rl.resetIn}s.` };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password: parsed.data.password,
    options: {
      data: { full_name: sanitizeText(parsed.data.name), audience: "patient" },
    },
  });

  if (error || !data.user) {
    const message = error?.message ?? "";
    if (message.toLowerCase().includes("already registered")) {
      return { success: false, error: "Este e-mail já possui conta. Entre para reservar." };
    }
    return { success: false, error: "Não foi possível criar a conta." };
  }

  const name = sanitizeText(parsed.data.name).slice(0, 200) || "Paciente";
  try {
    await prisma.patient.upsert({
      where: { authUserId: data.user.id },
      update: { name, email },
      create: {
        authUserId: data.user.id,
        name,
        email,
      },
    });
  } catch {
    return { success: false, error: "Conta criada, mas o perfil do paciente falhou. Entre e tente de novo." };
  }

  return {
    success: true,
    redirectTo: safeMarketplaceRedirect(parsed.data.redirect) ?? "/buscar",
    needsEmailConfirmation: !data.session,
  };
}
