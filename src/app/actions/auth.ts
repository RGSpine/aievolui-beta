"use server";

import { createSupabaseServerClient, createSupabaseAdminClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit, LOGIN_RATE_LIMIT, SIGNUP_RATE_LIMIT } from "@/lib/rate-limit";
import { isPlatformOwnerEmail } from "@/lib/plan-limits";
import { isProfessionalProfileComplete } from "@/lib/auth/google-profile";
import { syncGoogleAuthUser } from "@/lib/auth/sync-google-auth-user";

export interface GoogleSignInActionResult {
  success: boolean;
  url?: string;
  error?: string;
}

export interface SignupActionResult {
  success: boolean;
  error?: string;
}

export interface LoginActionResult {
  success: boolean;
  error?: string;
}

export interface ForgotPasswordResult {
  success: boolean;
  error?: string;
}

export interface ResendConfirmationResult {
  success: boolean;
  error?: string;
}

// Ação para recuperação de senha
export async function forgotPasswordAction(email: string): Promise<ForgotPasswordResult> {
  try {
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

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/reset-password`,
    });

    if (error) {
      console.error("Erro ao enviar e-mail de recuperação:", error);
      // Não revelar se o e-mail existe ou não por segurança
      return { success: true }; // Sempre retorna sucesso para não expor informações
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

export async function logoutAction(): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut();
    
    if (error) {
      console.error("Erro ao fazer logout:", error);
      return { success: false, error: error.message };
    }
    
    return { success: true };
  } catch (error) {
    console.error("Erro no logoutAction:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro desconhecido",
    };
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
      const result = await supabase.auth.signInWithPassword({ email, password });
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
      if (errMsg.includes("Email not confirmed")) {
        return { success: false, error: "Confirme seu e-mail antes de fazer login. Verifique sua caixa de entrada." };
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
    const signupEmail = formData.get("email") as string;
    if (signupEmail) {
      const rateCheck = await enforceRateLimit(`signup:${signupEmail.toLowerCase()}`, SIGNUP_RATE_LIMIT);
      if (!rateCheck.allowed) {
        return { success: false, error: "Muitas tentativas de cadastro. Tente novamente mais tarde." };
      }
    }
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

    const email = String(formData.get("email") ?? "").trim();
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
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { name },
        emailRedirectTo: `${appUrl}/auth/confirm`,
      },
    });

    if (signUpError) {
      return { success: false, error: signUpError.message };
    }

    const authUserId = signUpData.user?.id;

    // Se não há sessão (confirmação de e-mail ativada), confirma o usuário e faz login
    // para que possa assinar um plano imediatamente na página de planos
    if (!signUpData.session && authUserId) {
      try {
        const supabaseAdmin = createSupabaseAdminClient();
        await supabaseAdmin.auth.admin.updateUserById(authUserId, { email_confirm: true });
        const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
        if (signInErr) {
          console.warn("[signup] Login automático após confirmação falhou:", signInErr.message);
        }
      } catch (autoConfirmErr) {
        console.warn("[signup] Erro ao confirmar usuário automaticamente:", autoConfirmErr);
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

    try {
      const created = await prisma.user.create({
        data: {
          ...userData,
          basicoCheckoutRequired: true,
        },
      });
      const { ensureCrmProfile } = await import("@/lib/crm/sync-account");
      await ensureCrmProfile(created.id);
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

    return { success: true };
  } catch (error) {
    console.error("Erro no signupAction:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Erro desconhecido",
    };
  }
}
