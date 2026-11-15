"use server";

import { createSupabaseServerClient } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  sendFeedbackSchema,
  sendSupportFeedback,
} from "@/lib/support/send-feedback";

export interface SendFeedbackResult {
  success: boolean;
  error?: string;
}

export async function sendFeedbackAction(data: {
  category: string;
  subject: string;
  message: string;
}): Promise<SendFeedbackResult> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !authUser?.email) {
      return { success: false, error: "Faça login para enviar sua mensagem." };
    }

    const rateCheck = await enforceRateLimit(`support:${authUser.email}`, {
      maxRequests: 5,
      windowSeconds: 3600,
    });
    if (!rateCheck.allowed) {
      return {
        success: false,
        error: `Você já enviou muitas mensagens. Tente novamente em ${rateCheck.resetIn} segundos.`,
      };
    }

    const parsed = sendFeedbackSchema.safeParse(data);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues.map((issue) => issue.message).join(" "),
      };
    }

    const dbUser = await prisma.user.findFirst({
      where: {
        OR: [{ authUserId: authUser.id }, { email: authUser.email }],
      },
      select: { name: true, email: true, plan: true, profession: true, id: true },
    });

    const sent = await sendSupportFeedback({
      authUserId: authUser.id,
      email: authUser.email,
      userId: dbUser?.id ?? null,
      userName: dbUser?.name ?? null,
      userPlan: dbUser?.plan ?? null,
      userProfession: dbUser?.profession ?? null,
      category: parsed.data.category,
      subject: parsed.data.subject,
      message: parsed.data.message,
      origin: "web",
    });
    if (!sent.ok) {
      return { success: false, error: sent.error };
    }
    return { success: true };
  } catch (error) {
    console.error("[support] Erro ao enviar feedback:", error);
    return {
      success: false,
      error: "Erro ao enviar mensagem. Tente novamente.",
    };
  }
}
