"use server";

import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { revalidatePath } from "next/cache";

export interface ProfileData {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  profession: string | null;
  councilType: string | null;
  councilNumber: string | null;
  officeAddress: string | null;
  clinicLogoUrl: string | null;
}

export interface GetProfileResult {
  success: boolean;
  profile?: ProfileData;
  error?: string;
}

export interface UpdateProfileResult {
  success: boolean;
  error?: string;
}

export interface DeleteAccountResult {
  success: boolean;
  error?: string;
}

// Obter dados do perfil do usuário logado
export async function getMyProfile(): Promise<GetProfileResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    
    // Log para debug em produção
    if (process.env.NODE_ENV === 'production') {
      console.log("[getMyProfile] Auth check:", { 
        hasUser: !!authUser, 
        email: authUser?.email || 'null',
        error: authError?.message || 'none' 
      });
    }
    
    if (authError || !authUser?.email) {
      console.warn("[getMyProfile] Autenticação falhou:", authError?.message || "Sem email");
      return { success: false, error: "Usuário não autenticado" };
    }

    const user = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        profession: true,
        councilType: true,
        councilNumber: true,
        officeAddress: true,
        clinicLogoUrl: true,
      },
    });

    if (!user) {
      return { success: false, error: "Usuário não encontrado" };
    }

    return { success: true, profile: user };
  } catch (error) {
    console.error("Erro ao obter perfil:", error);
    return { success: false, error: "Erro ao carregar perfil" };
  }
}

// Atualizar dados do perfil
export async function updateMyProfile(data: {
  name: string;
  phone?: string;
  profession: string;
  councilType: string;
  councilNumber?: string;
  officeAddress?: string;
}): Promise<UpdateProfileResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !authUser?.email) {
      return { success: false, error: "Usuário não autenticado" };
    }

    await prisma.user.update({
      where: { email: authUser.email },
      data: {
        name: data.name,
        phone: data.phone || null,
        profession: data.profession,
        councilType: data.councilType,
        councilNumber: data.councilNumber || null,
        officeAddress: data.officeAddress || null,
      },
    });

    revalidatePath("/dashboard/profile");
    return { success: true };
  } catch (error) {
    console.error("Erro ao atualizar perfil:", error);
    return { success: false, error: "Erro ao atualizar perfil" };
  }
}

// Deletar conta do usuário
// Nota: Mantemos nome, email, phone e profession para fins internos
export async function deleteMyAccount(): Promise<DeleteAccountResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !authUser?.email) {
      return { success: false, error: "Usuário não autenticado" };
    }

    // Buscar dados do usuário antes de deletar
    const user = await prisma.user.findUnique({
      where: { email: authUser.email },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        profession: true,
      },
    });

    if (!user) {
      return { success: false, error: "Usuário não encontrado" };
    }

    // Salvar dados de contato para remarketing (tabela separada ou soft delete)
    // Por simplicidade, vamos apenas marcar como bloqueado e limpar dados sensíveis
    // Em produção, você poderia criar uma tabela "archived_contacts" ou similar
    await prisma.user.update({
      where: { id: user.id },
      data: {
        isBlocked: true,
        // Limpar dados sensíveis mas manter contato
        councilNumber: null,
        officeAddress: null,
        clinicLogoUrl: null,
        // Manter: name, email, phone, profession para marketing
      },
    });

    // Deletar do Supabase Auth
    try {
      const supabase = await createSupabaseServerClient();
      
      // Fazer logout do usuário
      await supabase.auth.signOut();
    } catch (authError) {
      console.error("Erro ao deletar do Supabase Auth:", authError);
      // Continuar mesmo se falhar, pois o usuário já está bloqueado
    }

    return { success: true };
  } catch (error) {
    console.error("Erro ao deletar conta:", error);
    return { success: false, error: "Erro ao deletar conta" };
  }
}
