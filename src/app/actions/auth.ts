"use server";

import { createSupabaseServerClient, createSupabaseAdminClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import {
  enforceRateLimit,
  LOGIN_RATE_LIMIT,
  SIGNUP_RATE_LIMIT,
  FORGOT_PASSWORD_RATE_LIMIT,
} from "@/lib/rate-limit";
import { isPlatformOwnerEmail } from "@/lib/plan-limits";
import { isProfessionalProfileComplete } from "@/lib/auth/google-profile";
import { isUnconfirmedEmailError } from "@/lib/auth/email-confirmation";
import { signInConfirmingEmail } from "@/lib/auth/confirm-auth-email";
import { syncGoogleAuthUser } from "@/lib/auth/sync-google-auth-user";
import { getPasswordResetRedirectUrl, getPasswordRecoveryLandingUrl } from "@/lib/app-url";
import { cookies } from "next/headers";
import {
  PAID_ACCESS_COOKIE,
  PAID_ACCESS_COOKIE_MAX_AGE_SEC,
} from "@/lib/subscription-access";
import { isIncompletePlan } from "@/lib/plan-tier";
import { INTRA_USER_COOKIE } from "@/lib/intra-user/constants";
import { APP_AREA_COOKIE } from "@/lib/auth/app-area";
import { B2C_ACTIVE_PROFILE_COOKIE } from "@/lib/b2c/active-profile";

const POST_SIGNUP_PLANOS_PATH = "/dashboard/planos?from=signup";

async function setPaidAccessCookie(value: "0" | "1"): Promise<void> {
  const jar = await cookies();
  jar.set(PAID_ACCESS_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: PAID_ACCESS_COOKIE_MAX_AGE_SEC,
  });
}

/** Após login/logout: remove perfil Intra User para forçar seleção em contas de equipe. */
async function clearIntraUserCookie(): Promise<void> {
  try {
    const jar = await cookies();
    jar.delete(INTRA_USER_COOKIE);
  } catch {
    // cookie opcional
  }
}

/** `signOut` não pode pendurar o Logout no PWA quando a rede oscila. */
const LOGOUT_SIGNOUT_TIMEOUT_MS = 5000;

/**
 * Remove todos os cookies de sessão do Supabase Auth.
 * Cobre `sb-<ref>-auth-token` e os chunks do `@supabase/ssr` (`.0`, `.1`, …),
 * que de outro modo mantêm o usuário logado mesmo após o `signOut`.
 */
async function clearSupabaseAuthCookies(): Promise<{ cleared: string[] }> {
  const cleared: string[] = [];
  try {
    const jar = await cookies();
    for (const cookie of jar.getAll()) {
      if (!cookie.name.startsWith("sb-") || !cookie.name.includes("auth-token")) continue;
      try {
        jar.delete(cookie.name);
        cleared.push(cookie.name);
      } catch {
        // cookie já expirado
      }
    }
  } catch {
    // fora de contexto de request — os headers abaixo cobrem o resto
  }
  return { cleared };
}

/** Cookies auxiliares do app que guardam contexto de sessão. */
async function clearAuxiliarySessionCookies(): Promise<void> {
  try {
    const jar = await cookies();
    const expired = {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    };
    jar.set(PAID_ACCESS_COOKIE, "", expired);
    jar.delete(INTRA_USER_COOKIE);
    jar.set(APP_AREA_COOKIE, "", expired);
    // Perfil de saúde ativo (B2C) vinculado à sessão anterior.
    jar.set(B2C_ACTIVE_PROFILE_COOKIE, "", expired);
  } catch {
    // cookies opcionais no logout
  }
}

export interface GoogleSignInActionResult {
  success: boolean;
  url?: string;
  error?: string;
}

export interface SignupActionResult {
  success: boolean;
  error?: string;
  /** Fallback se o redirect do Server Action não for seguido pelo cliente. */
  redirectTo?: string;
}

export interface LoginActionResult {
  success: boolean;
  error?: string;
  /** Conta sem plano pago — cliente deve ir a /dashboard/planos (sem claim de produto). */
  needsCheckout?: boolean;
  redirectTo?: string;
}

export interface ForgotPasswordResult {
  success: boolean;
  error?: string;
}

export interface ConfirmPasswordRecoveryResult {
  success: boolean;
  error?: string;
}

export interface ResendConfirmationResult {
  success: boolean;
  error?: string;
}

// Ação para recuperação de senha (e-mail branded + token_hash no domínio da app)
export async function forgotPasswordAction(email: string): Promise<ForgotPasswordResult> {
  try {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      return { success: false, error: "Informe um e-mail válido." };
    }

    const rl = await enforceRateLimit(
      `forgot-password:${normalizedEmail}`,
      FORGOT_PASSWORD_RATE_LIMIT,
    );
    if (!rl.allowed) {
      return {
        success: false,
        error: `Aguarde ${rl.resetIn}s antes de solicitar outro e-mail de recuperação.`,
      };
    }

    const redirectTo = getPasswordResetRedirectUrl();
    const emailConfigured = Boolean(
      process.env.EMAIL_USER?.trim() && process.env.EMAIL_PASS?.trim(),
    );

    // Caminho preferido: generateLink + Nodemailer (evita /auth/v1/verify e scanner no link Supabase)
    if (emailConfigured) {
      let supabaseAdmin;
      try {
        supabaseAdmin = createSupabaseAdminClient();
      } catch (error) {
        console.error("[forgotPassword] admin client:", error);
        return {
          success: false,
          error: error instanceof Error ? error.message : "Supabase não configurado no ambiente.",
        };
      }

      const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
        type: "recovery",
        email: normalizedEmail,
        options: { redirectTo },
      });

      if (linkError) {
        const msg = linkError.message?.toLowerCase() ?? "";
        if (msg.includes("security purposes") || msg.includes("only request")) {
          return {
            success: false,
            error: "Aguarde cerca de 1 minuto antes de solicitar outro e-mail de recuperação.",
          };
        }
        // Não revelar se o e-mail existe
        if (
          msg.includes("not found") ||
          msg.includes("user not found") ||
          msg.includes("não encontrado")
        ) {
          return { success: true };
        }
        console.error("[forgotPassword] generateLink:", linkError);
        return { success: true };
      }

      const hashedToken = linkData?.properties?.hashed_token;
      if (!hashedToken) {
        console.error("[forgotPassword] hashed_token ausente");
        return {
          success: false,
          error: "Não foi possível gerar o link de recuperação. Tente novamente.",
        };
      }

      const recoveryUrl = getPasswordRecoveryLandingUrl(hashedToken);
      const metaName = linkData?.user?.user_metadata?.full_name ?? linkData?.user?.user_metadata?.name;
      const userName =
        typeof metaName === "string" && metaName.trim()
          ? metaName.trim()
          : normalizedEmail.split("@")[0];

      const { sendPasswordRecoveryEmail } = await import("@/lib/email");
      const emailResult = await sendPasswordRecoveryEmail(
        normalizedEmail,
        recoveryUrl,
        userName,
      );

      if (!emailResult.success) {
        console.error("[forgotPassword] envio branded:", emailResult.error);
        return {
          success: false,
          error: "Não foi possível enviar o e-mail. Tente novamente em instantes.",
        };
      }

      return { success: true };
    }

    // Fallback: mailer nativo do Supabase (dev sem EMAIL_* )
    let supabase;
    try {
      supabase = await createSupabaseServerClient();
    } catch (error) {
      console.error("[forgotPassword] client:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Supabase não configurado no ambiente.",
      };
    }

    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
      redirectTo,
    });

    if (error) {
      const msg = error.message?.toLowerCase() ?? "";
      if (msg.includes("security purposes") || msg.includes("only request")) {
        return {
          success: false,
          error: "Aguarde cerca de 1 minuto antes de solicitar outro e-mail de recuperação.",
        };
      }
      console.error("[forgotPassword] resetPasswordForEmail:", error);
      return { success: true };
    }

    return { success: true };
  } catch (error) {
    console.error("Erro no forgotPasswordAction:", error);
    return {
      success: false,
      error: "Erro ao processar solicitação. Tente novamente.",
    };
  }
}

/**
 * Consome o token_hash de recovery (server-side) e grava a sessão nos cookies.
 * Só deve ser chamado após clique explícito do usuário (anti-scanner).
 */
export async function confirmPasswordRecoveryAction(
  tokenHash: string,
): Promise<ConfirmPasswordRecoveryResult> {
  const trimmed = tokenHash.trim();
  if (!trimmed) {
    return { success: false, error: "Link inválido. Solicite um novo e-mail de recuperação." };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: trimmed,
      type: "recovery",
    });

    if (error || !data.session || !data.user) {
      console.error("[confirmPasswordRecovery]", error?.message ?? "sem sessão");
      return {
        success: false,
        error:
          "Link inválido ou já utilizado. Solicite um novo e-mail de recuperação e abra-o uma única vez.",
      };
    }

    return { success: true };
  } catch (err) {
    console.error("[confirmPasswordRecovery]", err);
    return { success: false, error: "Não foi possível validar o link. Tente novamente." };
  }
}

// Ação para reenviar e-mail de confirmação
export async function resendConfirmationAction(email: string): Promise<ResendConfirmationResult> {
  try {
    // Usar o admin client para ter mais controle
    const supabaseAdmin = createSupabaseAdminClient();
    
    console.log(`[resendConfirmation] Tentando reenviar para: ${email}`);

    const normalizedEmail = email.trim().toLowerCase();

    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: "magiclink",
      email: normalizedEmail,
      options: {
        redirectTo: `${process.env.NEXT_PUBLIC_APP_URL || "https://www.aievolui.com.br"}/dashboard`,
      },
    });

    if (linkError) {
      const msg = linkError.message?.toLowerCase() ?? "";
      const userNotFound =
        msg.includes("not found") ||
        msg.includes("não encontrado") ||
        msg.includes("user not found");
      if (userNotFound) {
        return { success: true };
      }
      console.error("[resendConfirmation] Erro ao gerar link:", linkError);
      return { success: false, error: "Erro ao gerar link de confirmação." };
    }

    const user = linkData?.user;
    if (user?.email_confirmed_at) {
      return {
        success: false,
        error: "Este e-mail já foi confirmado. Tente fazer login.",
      };
    }

    if (!linkData?.properties?.action_link) {
      console.error("[resendConfirmation] Link não gerado");
      return { success: false, error: "Erro ao gerar link de confirmação." };
    }

    console.log(`[resendConfirmation] Link gerado com sucesso para ${email}`);

    // Enviar email manualmente usando nosso sistema de email
    const { sendConfirmationEmail } = await import("@/lib/email");
    const emailResult = await sendConfirmationEmail(
      email,
      linkData.properties.action_link,
      user?.user_metadata?.name || email.split("@")[0]
    );

    if (!emailResult.success) {
      console.error("[resendConfirmation] Erro ao enviar email:", emailResult.error);
      return { success: false, error: "Erro ao enviar e-mail. Tente novamente." };
    }

    console.log(`[resendConfirmation] Email enviado com sucesso para ${email}`);
    return { success: true };
  } catch (error) {
    console.error("Erro no resendConfirmationAction:", error);
    return {
      success: false,
      error: "Erro ao processar solicitação. Tente novamente.",
    };
  }
}

export interface AuthPrefillResult {
  email?: string;
  name?: string;
}

export async function getAuthPrefillAction(): Promise<AuthPrefillResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return {};
    const metaName = user.user_metadata?.full_name ?? user.user_metadata?.name;
    return {
      email: user.email ?? undefined,
      name: typeof metaName === "string" && metaName.trim() ? metaName.trim() : undefined,
    };
  } catch {
    return {};
  }
}

/** Inicia OAuth Google via Supabase (login ou cadastro parcial). */
export async function signInWithGoogleAction(options?: {
  intent?: "login" | "signup";
  next?: string;
}): Promise<GoogleSignInActionResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
    const intent = options?.intent === "signup" ? "signup" : "login";
    const next =
      options?.next?.startsWith("/") && !options.next.startsWith("//")
        ? options.next
        : "/dashboard";

    const callbackUrl = new URL("/auth/callback", appUrl);
    callbackUrl.searchParams.set("next", next);
    callbackUrl.searchParams.set("intent", intent);

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callbackUrl.toString(),
        queryParams: {
          access_type: "offline",
          prompt: "select_account",
        },
      },
    });

    if (error || !data.url) {
      return {
        success: false,
        error: error?.message ?? "Não foi possível iniciar autenticação com Google.",
      };
    }

    return { success: true, url: data.url };
  } catch (err) {
    console.error("[signInWithGoogleAction]", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao conectar com Google.",
    };
  }
}

/** Completa cadastro após OAuth Google (dados profissionais manuais). */
export async function completeGoogleSignupAction(
  formData: FormData,
): Promise<SignupActionResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser?.email) {
      return { success: false, error: "Sessão inválida. Faça login com Google novamente." };
    }

    await syncGoogleAuthUser(authUser);

    const profession = String(formData.get("profession") ?? "").trim();
    const councilType = String(formData.get("councilType") ?? "").trim();
    const councilNumber = String(formData.get("councilNumber") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();
    const officeAddress = String(formData.get("officeAddress") ?? "").trim();
    const fullName = String(formData.get("fullName") ?? "").trim();

    if (!profession || !councilType) {
      return { success: false, error: "Informe profissão e conselho." };
    }

    if (profession !== "Estudante" && !councilNumber) {
      return { success: false, error: "Informe o número do conselho." };
    }

    let clinicLogoUrl: string | null = null;
    const clinicLogo = formData.get("clinicLogo");
    if (clinicLogo && clinicLogo instanceof File && clinicLogo.size > 0) {
      try {
        const logoPath = `logos/${Date.now()}-${clinicLogo.name}`;
        const buffer = Buffer.from(await clinicLogo.arrayBuffer());
        const { error: uploadError } = await supabase.storage
          .from("images")
          .upload(logoPath, buffer, {
            contentType: clinicLogo.type || "image/jpeg",
            upsert: false,
          });

        if (uploadError) {
          return {
            success: false,
            error: uploadError.message.includes("Bucket")
              ? "Bucket 'images' não encontrado no Supabase Storage."
              : `Erro ao enviar logo: ${uploadError.message}`,
          };
        }

        const { data: publicData } = supabase.storage.from("images").getPublicUrl(logoPath);
        clinicLogoUrl = publicData.publicUrl;
      } catch (uploadErr) {
        return {
          success: false,
          error: `Erro ao processar logo: ${uploadErr instanceof Error ? uploadErr.message : "Erro desconhecido"}`,
        };
      }
    }

    const email = authUser.email.trim().toLowerCase();
    const name =
      fullName ||
      (typeof authUser.user_metadata?.full_name === "string"
        ? authUser.user_metadata.full_name
        : typeof authUser.user_metadata?.name === "string"
          ? authUser.user_metadata.name
          : email.split("@")[0]);

    const existing = await prisma.user.findFirst({
      where: { OR: [{ authUserId: authUser.id }, { email }] },
      select: { id: true, basicoCheckoutRequired: true },
    });

    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          authUserId: authUser.id,
          name,
          phone: phone || null,
          profession,
          councilType,
          councilNumber: councilNumber || "",
          officeAddress: officeAddress || null,
          clinicLogoUrl: clinicLogoUrl ?? undefined,
        },
      });
    } else {
      const created = await prisma.user.create({
        data: {
          id: authUser.id,
          authUserId: authUser.id,
          email,
          name,
          phone: phone || null,
          profession,
          councilType,
          councilNumber: councilNumber || "",
          officeAddress: officeAddress || null,
          clinicLogoUrl,
          plan: "NONE",
          accountStatus: "INCOMPLETE",
          basicoCheckoutRequired: true,
        },
      });
      const { ensureCrmProfile } = await import("@/lib/crm/sync-account");
      await ensureCrmProfile(created.id);
    }

    if (isPlatformOwnerEmail(email)) {
      await prisma.user.updateMany({
        where: { email: { equals: email, mode: "insensitive" } },
        data: { role: "ADMIN" },
      });
    }

    return { success: true };
  } catch (error) {
    console.error("[completeGoogleSignupAction]", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro ao completar cadastro.",
    };
  }
}

export interface AuthProfileStatusResult {
  authenticated: boolean;
  profileComplete: boolean;
}

export async function getAuthProfileStatusAction(): Promise<AuthProfileStatusResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.email) return { authenticated: false, profileComplete: false };

    const dbUser = await prisma.user.findFirst({
      where: { OR: [{ authUserId: user.id }, { email: user.email }] },
      select: { profession: true, councilType: true, councilNumber: true },
    });

    return {
      authenticated: true,
      profileComplete: dbUser ? isProfessionalProfileComplete(dbUser) : false,
    };
  } catch {
    return { authenticated: false, profileComplete: false };
  }
}

export interface UpdatePasswordResult {
  success: boolean;
  error?: string;
}

export async function updatePasswordAction(password: string): Promise<UpdatePasswordResult> {
  const trimmed = password.trim();
  if (trimmed.length < 6) {
    return { success: false, error: "A senha deve ter no mínimo 6 caracteres." };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return { success: false, error: "Sessão inválida. Solicite um novo link de recuperação." };
    }

    const { error } = await supabase.auth.updateUser({ password: trimmed });
    if (error) {
      if (error.message.includes("same as the old password")) {
        return { success: false, error: "A nova senha deve ser diferente da senha atual." };
      }
      return { success: false, error: error.message || "Erro ao atualizar senha." };
    }
    return { success: true };
  } catch (err) {
    console.error("[updatePasswordAction]", err);
    return { success: false, error: "Erro inesperado. Tente novamente." };
  }
}

/**
 * Encerra a sessão (profissional e/ou paciente).
 *
 * Nunca "troca de área" nem curto-circuita: sair tem de deslogar de verdade.
 * - Remove cookies de auth do Supabase (todas as variantes/formatos, incl. PWA
 *   com cookies particionados e chunks `sb-xxx-auth-token.0/.1`).
 * - Limpa os cookies auxiliares (paid, intra, perfil B2C, área do app).
 * - Revoga a sessão no Supabase só quando há uma sessão real; chamar `signOut()`
 *   sem sessão devolve 403 ("session_not_found") e quebrava o logout.
 *
 * `scope` vem do header `User-Agent`: navegador comum usa `global` (revoga os
 * refresh tokens da conta); o WebView do app instalado no iOS usa `local`
 * (revoga só este aparelho e evita o 403 que o WebView produz no global).
 */
export async function logoutAction(): Promise<{ success: boolean; error?: string; redirectTo?: string }> {
  try {
    const supabase = await createSupabaseServerClient();

    // Revoga a sessão atual (cookie) com tolerância total: com sessão já
    // expirada o Supabase responde 403 "session_not_found" — não é motivo para
    // travar o logout, a limpeza de cookies abaixo resolve nos dois casos.
    try {
      await Promise.race([
        supabase.auth.signOut({ scope: "local" }),
        new Promise((resolve) => setTimeout(resolve, LOGOUT_SIGNOUT_TIMEOUT_MS)),
      ]);
    } catch (signOutError) {
      console.warn("[logout] signOut ignorado:", signOutError);
    }

    const { cleared } = await clearSupabaseAuthCookies();
    await clearAuxiliarySessionCookies();

    console.info("[logout] sessão encerrada.", { authCookiesCleared: cleared });
    return { success: true };
  } catch (error) {
    console.error("Erro no logoutAction:", error);
    // Mesmo com falha no Supabase, a limpeza local é o mínimo para o usuário sair.
    try {
      await clearSupabaseAuthCookies();
      await clearAuxiliarySessionCookies();
      return { success: true };
    } catch {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Erro desconhecido",
      };
    }
  }
}

export async function loginAction(email: string, password: string): Promise<LoginActionResult> {
  try {
    const rateCheck = await enforceRateLimit(`login:${email.toLowerCase()}`, LOGIN_RATE_LIMIT);
    if (!rateCheck.allowed) {
      return {
        success: false,
        error: `Muitas tentativas de login. Tente novamente em ${rateCheck.resetIn} segundos.`,
      };
    }
    let supabase;
    try {
      supabase = await createSupabaseServerClient();
    } catch (error) {
      console.error("Erro ao criar cliente Supabase:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Supabase não configurado no ambiente.",
      };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let signInError: any = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let data: any = null;

    try {
      const result = await signInConfirmingEmail(email, () =>
        supabase.auth.signInWithPassword({ email, password }),
      );
      data = result.data;
      signInError = result.error;
    } catch (networkError) {
      const err = networkError as Error & { cause?: { code?: string } };
      const msg = err.message || "";
      const code = err.cause?.code;
      if (msg.includes("fetch failed") || code === "ENOTFOUND" || code === "ECONNREFUSED") {
        return {
          success: false,
          error:
            "Não foi possível conectar ao servidor. Verifique sua conexão com a internet, se está no WSL confira o DNS (/etc/resolv.conf) ou se o projeto Supabase está ativo no dashboard.",
        };
      }
      throw networkError;
    }

    if (signInError) {
      console.error("Erro no login Supabase:", signInError);

      const errMsg = signInError.message ?? "";
      const errCause = signInError as { cause?: { code?: string } };
      if (errMsg.includes("fetch failed") || errCause?.cause?.code === "ENOTFOUND" || errCause?.cause?.code === "ECONNREFUSED") {
        return {
          success: false,
          error: "Não foi possível conectar ao servidor. Verifique sua conexão com a internet. Se estiver no WSL, confira o DNS ou se o projeto Supabase está ativo.",
        };
      }
      if (errMsg.includes("Invalid login credentials")) {
        return { success: false, error: "E-mail ou senha incorretos." };
      }
      if (isUnconfirmedEmailError(errMsg)) {
        return {
          success: false,
          error: "Não foi possível liberar o acesso agora. Tente entrar de novo em instantes.",
        };
      }

      return { success: false, error: errMsg || "Erro ao fazer login." };
    }

    if (!data.user) {
      return { success: false, error: "Não foi possível autenticar. Tente novamente." };
    }

    // Verifica se o usuário existe no banco de dados Prisma (busca por email para evitar dessincronização)
    let dbUser = await prisma.user.findUnique({
      where: { email: data.user.email ?? "" },
    });

    if (!dbUser) {
      // Tenta buscar pelo ID como fallback
      dbUser = await prisma.user.findUnique({
        where: { id: data.user.id },
      });
    }

    if (!dbUser) {
      // Se o usuário existe no Supabase Auth mas não no Prisma, 
      // cria o registro no Prisma para recuperar a sincronização
      console.warn("Usuário autenticado mas não encontrado no banco. Criando registro:", data.user.id);
      try {
        dbUser = await prisma.user.create({
          data: {
            id: data.user.id,
            authUserId: data.user.id,
            email: data.user.email,
            name: data.user.user_metadata?.name || data.user.email?.split('@')[0] || "Usuário",
            plan: "NONE",
            accountStatus: "INCOMPLETE",
            basicoCheckoutRequired: true,
          },
        });
        console.log("Registro de usuário criado com sucesso:", dbUser.id);
      } catch (createError) {
        console.error("Erro ao criar registro de recuperação:", createError);
        return { 
          success: false, 
          error: "Erro ao sincronizar conta. Entre em contato com o suporte." 
        };
      }
    }

    // Sincroniza o ID se necessário (caso o usuário foi encontrado por email mas com ID diferente)
    if (dbUser.id !== data.user.id) {
      console.warn("ID do banco diferente do Supabase Auth. Atualizando...");
      try {
        await prisma.user.update({
          where: { email: data.user.email ?? "" },
          data: { id: data.user.id, authUserId: data.user.id },
        });
      } catch (updateError) {
        console.warn("Não foi possível atualizar ID do usuário:", updateError);
        // Não falha o login por isso
      }
    }

    // Garante auth_user_id preenchido (para RLS/PostgREST quando habilitado)
    if (!dbUser.authUserId && data.user.id) {
      try {
        await prisma.user.update({
          where: { id: dbUser.id },
          data: { authUserId: data.user.id },
        });
      } catch {
        // Não falha o login
      }
    }

    // Dono da plataforma: sempre ADMIN no Prisma (painel /admin, APIs e consistência)
    if (data.user.email && isPlatformOwnerEmail(data.user.email)) {
      try {
        await prisma.user.updateMany({
          where: {
            OR: [
              { email: { equals: data.user.email, mode: "insensitive" } },
              { id: data.user.id },
            ],
          },
          data: { role: "ADMIN" },
        });
      } catch (e) {
        console.warn("[login] Não foi possível garantir role ADMIN para o dono:", e);
      }
    }

    const paid =
      Boolean(dbUser.stripeSubscriptionId) ||
      dbUser.isInfluencer ||
      isPlatformOwnerEmail(data.user.email);
    await setPaidAccessCookie(paid ? "1" : "0");
    await clearIntraUserCookie();

    // Sem Stripe (e sem isenção) → planos. Não depender só do texto de `plan`
    // (INCOMPLETE/NONE/Sem plano ou legado inconsistente).
    if (!paid) {
      return {
        success: true,
        needsCheckout: true,
        redirectTo: POST_SIGNUP_PLANOS_PATH,
      };
    }

    return { success: true };
  } catch (error) {
    console.error("Erro no loginAction:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro desconhecido",
    };
  }
}

export async function signupAction(formData: FormData): Promise<SignupActionResult> {
  try {
    const signupEmailRaw = formData.get("email") as string;
    // Rate limit só mais abaixo — na criação Auth nova. Retomar cadastro incompleto
    // (e-mail já existe) não deve consumir a cota (ex.: após delete no admin).
    // Cria o cliente Supabase para operações de servidor
    let supabase;
    try {
      supabase = await createSupabaseServerClient();
    } catch (error) {
      console.error("Erro ao criar cliente Supabase:", error);
      return {
        success: false,
        error: error instanceof Error ? error.message : "Supabase não configurado no ambiente.",
      };
    }

    const email = String(formData.get("email") ?? signupEmailRaw ?? "").trim();
    const password = String(formData.get("password") ?? "").trim();
    const name = String(formData.get("fullName") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();
    const profession = String(formData.get("profession") ?? "").trim();
    const councilType = String(formData.get("councilType") ?? "").trim();
    const councilNumber = String(formData.get("councilNumber") ?? "").trim();
    const officeAddress = String(formData.get("officeAddress") ?? "").trim();

    if (!email || !password || !name) {
      return { success: false, error: "Preencha os campos obrigatórios." };
    }

    if (!profession || !councilType) {
      return { success: false, error: "Informe profissão e conselho." };
    }

    // Número do conselho é obrigatório apenas se NÃO for Estudante
    if (profession !== "Estudante" && !councilNumber) {
      return { success: false, error: "Informe o número do conselho." };
    }

    let clinicLogoUrl: string | null = null;
    const clinicLogo = formData.get("clinicLogo");

    if (clinicLogo && clinicLogo instanceof File && clinicLogo.size > 0) {
      try {
        const logoPath = `logos/${Date.now()}-${clinicLogo.name}`;
        const buffer = Buffer.from(await clinicLogo.arrayBuffer());

        // Verifica se o bucket "images" existe e faz o upload
        const { error: uploadError } = await supabase.storage
          .from("images")
          .upload(logoPath, buffer, {
            contentType: clinicLogo.type || "image/jpeg",
            upsert: false,
          });

        if (uploadError) {
          console.error("Erro ao fazer upload da logo:", uploadError);
          // Se o bucket não existir, retorna erro específico
          if (uploadError.message.includes("Bucket") || uploadError.message.includes("not found")) {
            return {
              success: false,
              error: "Bucket 'images' não encontrado no Supabase Storage. Crie o bucket no dashboard do Supabase.",
            };
          }
          return {
            success: false,
            error: `Erro ao enviar logo: ${uploadError.message}`,
          };
        }

        const { data: publicData } = supabase.storage
          .from("images")
          .getPublicUrl(logoPath);

        clinicLogoUrl = publicData.publicUrl;
      } catch (uploadErr) {
        console.error("Erro inesperado no upload da logo:", uploadErr);
        return {
          success: false,
          error: `Erro ao processar logo: ${uploadErr instanceof Error ? uploadErr.message : "Erro desconhecido"}`,
        };
      }
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

    // Preferir Admin API: cria usuário já confirmado SEM enviar e-mail de confirmação.
    // O signUp público dispara e-mail e estoura o rate limit do Supabase ("email rate limit exceeded")
    // após poucas tentativas no mesmo endereço — quebrando o fluxo Planos.
    let authUserId: string | null = null;
    try {
      const rateCheck = await enforceRateLimit(
        `signup:${email.toLowerCase()}`,
        SIGNUP_RATE_LIMIT,
      );
      if (!rateCheck.allowed) {
        const mins = Math.max(1, Math.ceil(rateCheck.resetIn / 60));
        return {
          success: false,
          error: `Muitas tentativas de cadastro. Aguarde cerca de ${mins} min e tente de novo (ou faça login se a conta já existir).`,
        };
      }

      const supabaseAdmin = createSupabaseAdminClient();
      const { data: createdAuth, error: createAuthError } =
        await supabaseAdmin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { name },
        });

      if (createAuthError) {
        const msg = (createAuthError.message ?? "").toLowerCase();
        const alreadyExists =
          msg.includes("already") ||
          msg.includes("registered") ||
          msg.includes("exists") ||
          createAuthError.status === 422;

        if (alreadyExists) {
          // Auth já existe (tentativa anterior incompleta): tenta entrar e seguir o fluxo.
          const { data: signInData, error: signInErr } =
            await supabase.auth.signInWithPassword({ email, password });
          if (signInErr) {
            return {
              success: false,
              error:
                "Este e-mail já está cadastrado. Faça login ou use a recuperação de senha.",
            };
          }
          authUserId = signInData.user?.id ?? null;

          const existingDb = await prisma.user.findFirst({
            where: {
              OR: [
                ...(authUserId ? [{ authUserId }, { id: authUserId }] : []),
                { email },
              ],
            },
            select: {
              id: true,
              plan: true,
              basicoCheckoutRequired: true,
              stripeSubscriptionId: true,
            },
          });

          if (existingDb) {
            const stillNeedsCheckout =
              isIncompletePlan(existingDb.plan) ||
              !existingDb.stripeSubscriptionId ||
              Boolean(existingDb.basicoCheckoutRequired);
            if (stillNeedsCheckout) {
              // Garante PENDING (nunca deixar BASICO/ATIVO sem Stripe).
              if (
                existingDb.plan !== "NONE" ||
                !existingDb.basicoCheckoutRequired
              ) {
                await prisma.user.update({
                  where: { id: existingDb.id },
                  data: {
                    plan: "NONE",
                    accountStatus: "INCOMPLETE",
                    basicoCheckoutRequired: true,
                  },
                });
              }
              await setPaidAccessCookie("0");
              // Retoma o fluxo de escolha de plano sem recriar o usuário.
              // Cliente faz navigation full-page (cookies já setados pelo signIn).
              return { success: true, redirectTo: POST_SIGNUP_PLANOS_PATH };
            }
            return {
              success: false,
              error: "Este e-mail já está cadastrado. Tente fazer login.",
            };
          }
          // Auth existe, Prisma não — cai no create abaixo.
        } else if (
          msg.includes("rate limit") ||
          msg.includes("email rate") ||
          msg.includes("over_email_send_rate_limit")
        ) {
          return {
            success: false,
            error:
              "Limite temporário de e-mails do provedor de autenticação. Aguarde alguns minutos e tente novamente (ou use outro e-mail).",
          };
        } else {
          return {
            success: false,
            error: createAuthError.message || "Não foi possível criar a conta.",
          };
        }
      } else {
        authUserId = createdAuth.user?.id ?? null;
        const { data: signInData, error: signInErr } =
          await supabase.auth.signInWithPassword({ email, password });
        if (signInErr || !signInData.session) {
          console.error("[signup] Login após createUser falhou:", signInErr?.message);
          return {
            success: false,
            error:
              "Conta criada, mas não foi possível iniciar a sessão. Tente fazer login e escolha o plano.",
          };
        }
      }
    } catch (adminErr) {
      if (
        typeof adminErr === "object" &&
        adminErr !== null &&
        "digest" in adminErr &&
        typeof (adminErr as { digest?: unknown }).digest === "string" &&
        String((adminErr as { digest: string }).digest).startsWith("NEXT_REDIRECT")
      ) {
        throw adminErr;
      }
      console.warn("[signup] Admin createUser indisponível, fallback signUp:", adminErr);
      // Fallback (sem service role): signUp público.
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { name },
          emailRedirectTo: `${appUrl}/auth/confirm`,
        },
      });

      if (signUpError) {
        const msg = (signUpError.message ?? "").toLowerCase();
        if (msg.includes("rate limit") || msg.includes("email rate")) {
          return {
            success: false,
            error:
              "Limite temporário de e-mails do provedor de autenticação. Aguarde alguns minutos e tente novamente.",
          };
        }
        if (msg.includes("already") || msg.includes("registered")) {
          return {
            success: false,
            error: "Este e-mail já está cadastrado. Tente fazer login.",
          };
        }
        return { success: false, error: signUpError.message };
      }

      authUserId = signUpData.user?.id ?? null;
      if (!signUpData.session && authUserId) {
        try {
          const supabaseAdmin = createSupabaseAdminClient();
          await supabaseAdmin.auth.admin.updateUserById(authUserId, {
            email_confirm: true,
          });
          await supabase.auth.signInWithPassword({ email, password });
        } catch (autoConfirmErr) {
          console.warn("[signup] Erro ao confirmar usuário automaticamente:", autoConfirmErr);
        }
      }
    }

    const userData: {
      id?: string;
      email: string;
      name: string;
      phone: string | null;
      profession: string;
      councilType: string;
      councilNumber: string;
      officeAddress: string | null;
      clinicLogoUrl: string | null;
    } = {
      email,
      name,
      phone: phone || null,
      profession,
      councilType,
      councilNumber,
      officeAddress: officeAddress || null,
      clinicLogoUrl,
    };

    if (authUserId) {
      userData.id = authUserId;
    }

    // Sem sessão cookie o proxy manda /dashboard/* → /login e o fluxo Planos some.
    const {
      data: { session: activeSession },
    } = await supabase.auth.getSession();
    if (!activeSession) {
      const { data: retrySignIn, error: retryErr } =
        await supabase.auth.signInWithPassword({ email, password });
      if (retryErr || !retrySignIn.session) {
        return {
          success: false,
          error:
            "Não foi possível autenticar após o cadastro. Tente fazer login com o mesmo e-mail e senha.",
        };
      }
    }

    try {
      const created = await prisma.user.create({
        data: {
          ...userData,
          // Conta só fica ativa após escolher plano + Stripe Checkout.
          // NUNCA gravar plan:"BASICO" ou status ativo aqui.
          plan: "NONE",
          accountStatus: "INCOMPLETE",
          basicoCheckoutRequired: true,
          ...(authUserId ? { authUserId } : {}),
        },
      });
      // CRM não bloqueia o funil de planos (signup ~5s vinha daqui + Auth).
      void import("@/lib/crm/sync-account")
        .then(({ ensureCrmProfile }) => ensureCrmProfile(created.id))
        .catch((err) => console.warn("[signup] ensureCrmProfile:", err));
    } catch (dbError) {
      console.error("Erro ao criar usuário no banco de dados:", dbError);
      
      const msg = dbError instanceof Error ? dbError.message : "";
      
      if (msg.includes("Can't reach database server") || msg.includes("can't reach database server")) {
        return {
          success: false,
          error: "Não foi possível conectar ao banco de dados. Verifique: (1) Supabase Dashboard se o projeto está ativo (sem pausa), (2) DATABASE_URL no .env está correta e copiada do Supabase (Settings > Database > Connection string), (3) Tente a porta 5432 (Session pooler) em vez da 6543. Veja docs/SUPABASE-DB-TROUBLESHOOTING.md",
        };
      }
      if (msg.includes("FATAL") || msg.includes("Tenant or user not found")) {
        return {
          success: false,
          error: "Erro de conexão. Atualize a DATABASE_URL no .env com a connection string do Supabase (Settings > Database). Use o pooler na porta 5432 (Session) e adicione ?pgbouncer=true se usar porta 6543 (Transaction).",
        };
      }
      if (msg.includes("Unique constraint") || msg.includes("duplicate key")) {
        // Pode ser retomada de tentativa anterior — se ainda precisa de checkout, segue.
        const existing = await prisma.user.findFirst({
          where: { OR: [{ email }, ...(authUserId ? [{ authUserId }, { id: authUserId }] : [])] },
          select: {
            plan: true,
            basicoCheckoutRequired: true,
            stripeSubscriptionId: true,
          },
        });
        const stillNeedsCheckout =
          isIncompletePlan(existing?.plan) ||
          !existing?.stripeSubscriptionId ||
          Boolean(existing?.basicoCheckoutRequired);
        if (stillNeedsCheckout && existing) {
          // Garante estado PENDING mesmo se tentativa anterior gravou BASICO.
          await prisma.user.updateMany({
            where: {
              OR: [{ email }, ...(authUserId ? [{ authUserId }, { id: authUserId }] : [])],
            },
            data: {
              plan: "NONE",
              accountStatus: "INCOMPLETE",
              basicoCheckoutRequired: true,
            },
          });
          await setPaidAccessCookie("0");
          return { success: true, redirectTo: POST_SIGNUP_PLANOS_PATH };
        }
        return {
          success: false,
          error: "Este e-mail já está cadastrado. Tente fazer login.",
        };
      }
      
      return {
        success: false,
        error: msg || "Erro ao salvar dados. Tente novamente.",
      };
    }

    await setPaidAccessCookie("0");
    // Sessão cookie OK — NÃO usar redirect() do Next aqui.
    // redirect() na mesma resposta do Set-Cookie causa race: o request seguinte
    // a /dashboard/planos chega sem refresh token válido → AuthApiError em loop.
    return { success: true, redirectTo: POST_SIGNUP_PLANOS_PATH };
  } catch (error) {
    // Sem tratamento de NEXT_REDIRECT — esta action não chama mais redirect().
    console.error("Erro no signupAction:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro desconhecido",
    };
  }
}
