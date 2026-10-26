"use server";

import type { User as AuthUser } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { enforceRateLimit, SIGNUP_RATE_LIMIT } from "@/lib/rate-limit";
import { confirmAuthUserEmail } from "@/lib/auth/confirm-auth-email";
import { firstZodError } from "@/lib/marketplace/schemas";
import { safeMarketplaceRedirect } from "@/lib/marketplace/paths";
import { registerB2cPatientSchema } from "@/lib/b2c/schemas";
import { ensureB2cPatientAndPrimaryProfile } from "@/lib/b2c/patient-session";
import { isMapInviteToken, redeemMapInviteForAuthUser } from "@/lib/b2c/professional-link";
import { clearMapInviteCookie, readMapInviteToken } from "@/lib/b2c/map-invite-cookie";

export type RegisterMarketplacePatientResult =
  | { success: true; redirectTo: string }
  | { success: false; error: string };

function authUserAlreadyExists(message: string, code?: string): boolean {
  const msg = message.toLowerCase();
  return (
    code === "email_exists" ||
    code === "user_already_exists" ||
    msg.includes("already") ||
    msg.includes("registered") ||
    msg.includes("exists")
  );
}

export async function registerMarketplacePatient(
  raw: unknown,
): Promise<RegisterMarketplacePatientResult> {
  const parsed = registerB2cPatientSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: firstZodError(parsed.error) };
  }

  const email = parsed.data.email.toLowerCase();
  const rl = await enforceRateLimit(`marketplace-signup:${email}`, SIGNUP_RATE_LIMIT);
  if (!rl.allowed) {
    return { success: false, error: `Muitas tentativas. Tente em ${rl.resetIn}s.` };
  }

  const name = sanitizeText(parsed.data.name).slice(0, 200) || "Paciente";
  const phone = parsed.data.phone ?? null;
  let dateOfBirth: Date | null = null;
  if (parsed.data.dateOfBirth) {
    const birth = new Date(`${parsed.data.dateOfBirth}T12:00:00.000Z`);
    if (Number.isNaN(birth.getTime()) || birth.getTime() > Date.now()) {
      return { success: false, error: "Data de nascimento inválida." };
    }
    dateOfBirth = birth;
  }

  // Admin API: conta já confirmada, sem e-mail de confirmação (o envio do Supabase
  // falha com frequência e bloqueava o login no iPhone). A sessão é aberta no
  // cliente via POST /api/auth/login — cookies de Server Action não gravam no Safari/PWA.
  const metadata = {
    full_name: name,
    name,
    audience: "patient",
    ...(phone ? { phone } : {}),
  };

  let authUser: AuthUser;
  try {
    const supabaseAdmin = createSupabaseAdminClient();
    const { data: createdAuth, error: createAuthError } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        password: parsed.data.password,
        email_confirm: true,
        user_metadata: metadata,
      });

    if (createAuthError || !createdAuth.user) {
      const message = createAuthError?.message ?? "";
      if (authUserAlreadyExists(message, createAuthError?.code)) {
        await confirmAuthUserEmail(email);
        return {
          success: false,
          error: "Este e-mail já possui conta. Entre para continuar.",
        };
      }
      return { success: false, error: "Não foi possível criar a conta." };
    }
    authUser = createdAuth.user;
  } catch (adminErr) {
    console.warn("[patient-signup] Admin createUser indisponível.", adminErr);
    return {
      success: false,
      error: "Não foi possível criar a conta agora. Tente de novo em instantes.",
    };
  }

  try {
    await prisma.patient.upsert({
      where: { authUserId: authUser.id },
      update: {
        name,
        email,
        ...(phone ? { phone } : {}),
        ...(dateOfBirth ? { dateOfBirth } : {}),
      },
      create: {
        authUserId: authUser.id,
        name,
        email,
        phone,
        dateOfBirth,
      },
    });
    await ensureB2cPatientAndPrimaryProfile(authUser);
  } catch {
    return {
      success: false,
      error: "Conta criada, mas o perfil do paciente falhou. Entre e tente de novo.",
    };
  }

  const inviteToken =
    parsed.data.inviteToken && isMapInviteToken(parsed.data.inviteToken)
      ? parsed.data.inviteToken
      : await readMapInviteToken();
  if (inviteToken) {
    try {
      const linked = await redeemMapInviteForAuthUser(authUser.id, inviteToken);
      if (linked) await clearMapInviteCookie();
    } catch {
      // A conta fica válida. O login seguinte tenta o convite de novo.
    }
  }

  return {
    success: true,
    redirectTo: safeMarketplaceRedirect(parsed.data.redirect) ?? "/mapa-saude",
  };
}
