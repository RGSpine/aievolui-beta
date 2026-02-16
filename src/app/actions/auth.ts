"use server";

import { createSupabaseServerClient, createSupabaseAdminClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, LOGIN_RATE_LIMIT, SIGNUP_RATE_LIMIT } from "@/lib/rate-limit";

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

    // Primeiro, verificar se o usuário existe e não está confirmado
    const { data: userData, error: userError } = await supabaseAdmin.auth.admin.listUsers();
    
    if (userError) {
      console.error("[resendConfirmation] Erro ao listar usuários:", userError);
      return { success: false, error: "Erro ao verificar usuário." };
    }

    const user = userData.users.find(u => u.email?.toLowerCase() === email.toLowerCase());
    
    if (!user) {
      console.log("[resendConfirmation] Usuário não encontrado");
      // Não revelar se o email existe ou não por segurança
      return { success: true }; // Retorna sucesso mesmo assim
    }

    if (user.email_confirmed_at) {
      console.log("[resendConfirmation] Email já confirmado");
      return { success: false, error: "Este e-mail já foi confirmado. Tente fazer login." };
    }

    // Gerar novo link de confirmação usando magiclink (confirma o email automaticamente)
    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: email,
      options: {
        redirectTo: `${process.env.NEXT_PUBLIC_APP_URL || 'https://www.aievolui.com.br'}/dashboard`,
      },
    });

    if (linkError) {
      console.error("[resendConfirmation] Erro ao gerar link:", linkError);
      return { success: false, error: "Erro ao gerar link de confirmação." };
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
      user.user_metadata?.name || email.split('@')[0]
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
    const rateCheck = checkRateLimit(`login:${email.toLowerCase()}`, LOGIN_RATE_LIMIT);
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

    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (signInError) {
      console.error("Erro no login Supabase:", signInError);
      
      // Traduz mensagens de erro comuns
      if (signInError.message.includes("Invalid login credentials")) {
        return { success: false, error: "E-mail ou senha incorretos." };
      }
      if (signInError.message.includes("Email not confirmed")) {
        return { success: false, error: "Confirme seu e-mail antes de fazer login. Verifique sua caixa de entrada." };
      }
      
      return { success: false, error: signInError.message };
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
          data: { id: data.user.id },
        });
      } catch (updateError) {
        console.warn("Não foi possível atualizar ID do usuário:", updateError);
        // Não falha o login por isso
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
      const rateCheck = checkRateLimit(`signup:${signupEmail.toLowerCase()}`, SIGNUP_RATE_LIMIT);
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

    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name,
        },
      },
    });

    if (signUpError) {
      return { success: false, error: signUpError.message };
    }

    const authUserId = signUpData.user?.id;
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
      await prisma.user.create({ data: userData });
    } catch (dbError) {
      console.error("Erro ao criar usuário no banco de dados:", dbError);
      
      // Se o erro for de conexão, fornece mensagem mais clara
      if (dbError instanceof Error) {
        if (dbError.message.includes("FATAL") || dbError.message.includes("Tenant or user not found")) {
          return {
            success: false,
            error: "Erro de conexão com o banco de dados. A DATABASE_URL pode estar desatualizada. Copie a connection string ATUALIZADA do Supabase Dashboard (Settings > Database > Transaction pooler) e adicione ?pgbouncer=true no final.",
          };
        }
        if (dbError.message.includes("Unique constraint")) {
          return {
            success: false,
            error: "Este e-mail já está cadastrado. Tente fazer login.",
          };
        }
      }
      
      return {
        success: false,
        error: `Erro ao salvar dados: ${dbError instanceof Error ? dbError.message : "Erro desconhecido"}`,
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
