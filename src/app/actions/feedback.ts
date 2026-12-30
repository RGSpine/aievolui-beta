"use server";

/**
 * Server Actions de feedback do profissional (coleta + consentimento + revogação).
 *
 * Regras:
 * - Toda entrada validada com Zod.
 * - Requer sessão autenticada (Supabase Auth) — o feedback é do profissional logado.
 * - Comentário sanitizado com `sanitizeText` antes de persistir.
 * - Nenhum dado de paciente entra aqui.
 */

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { sanitizeText } from "@/lib/sanitize";
import {
  FEEDBACK_COMMENT_MAX_LENGTH,
  shouldPromptFeedbackForUser,
} from "@/lib/feedback/social-proof";

async function getAuthenticatedDbUser() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();
  if (error || !authUser) return null;

  return prisma.user.findFirst({
    where: {
      OR: [
        { authUserId: authUser.id },
        { email: authUser.email ?? "" },
      ],
    },
    select: {
      id: true,
      name: true,
      email: true,
      profession: true,
      officeAddress: true,
    },
  });
}

const SubmitFeedbackSchema = z.object({
  rating: z.number().int().min(0).max(10),
  comment: z.string().max(FEEDBACK_COMMENT_MAX_LENGTH).optional().default(""),
  displayConsent: z.boolean(),
  profession: z.string().max(120).optional().default(""),
  city: z.string().max(120).optional().default(""),
});

export type SubmitFeedbackInput = z.input<typeof SubmitFeedbackSchema>;

export type SubmitFeedbackResult =
  | { success: true }
  | { success: false; error: string };

export async function submitFeedback(raw: unknown): Promise<SubmitFeedbackResult> {
  const parsed = SubmitFeedbackSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: "Dados inválidos. Revise a nota e o comentário." };
  }
  const dbUser = await getAuthenticatedDbUser();
  if (!dbUser) return { success: false, error: "Não autenticado." };

  const cleanComment = sanitizeText(parsed.data.comment ?? "").trim();
  const cleanProfession = sanitizeText(parsed.data.profession ?? "").trim();
  const cleanCity = sanitizeText(parsed.data.city ?? "").trim();

  // Um feedback por conta: se já existe, atualiza o registro.
  const existing = await prisma.userFeedback.findFirst({
    where: { userId: dbUser.id },
    select: { id: true },
  });

  const consentNow = parsed.data.displayConsent;
  const consentFields = consentNow
    ? { displayConsent: true, displayConsentAt: new Date(), displayConsentRevokedAt: null }
    : { displayConsent: false };

  try {
    if (existing) {
      await prisma.userFeedback.update({
        where: { id: existing.id },
        data: {
          rating: parsed.data.rating,
          comment: cleanComment || null,
          profession: cleanProfession || dbUser.profession || null,
          city: cleanCity || null,
          ...consentFields,
          // Conteúdo mudou: volta para fila de aprovação do admin.
          status: "PENDING",
          approvedAt: null,
          approvedBy: null,
        },
      });
    } else {
      await prisma.userFeedback.create({
        data: {
          userId: dbUser.id,
          rating: parsed.data.rating,
          comment: cleanComment || null,
          profession: cleanProfession || dbUser.profession || null,
          city: cleanCity || null,
          displayConsent: consentNow,
          displayConsentAt: consentNow ? new Date() : null,
        },
      });
    }
    return { success: true };
  } catch (error) {
    console.error("[submitFeedback]", error);
    return { success: false, error: "Não foi possível salvar o feedback agora." };
  }
}

/** Retorna o feedback atual do usuário (para exibir/editar/revogar). */
export async function getMyFeedback() {
  const dbUser = await getAuthenticatedDbUser();
  if (!dbUser) return { success: false as const, error: "Não autenticado." };
  const row = await prisma.userFeedback.findFirst({
    where: { userId: dbUser.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      rating: true,
      comment: true,
      profession: true,
      city: true,
      displayConsent: true,
      displayConsentAt: true,
      displayConsentRevokedAt: true,
      status: true,
      createdAt: true,
    },
  });
  return { success: true as const, feedback: row };
}

/** Revoga o consentimento de exibição (o depoimento sai do site imediatamente). */
export async function revokeFeedbackConsent(): Promise<SubmitFeedbackResult> {
  const dbUser = await getAuthenticatedDbUser();
  if (!dbUser) return { success: false, error: "Não autenticado." };
  try {
    await prisma.userFeedback.updateMany({
      where: { userId: dbUser.id, displayConsentRevokedAt: null },
      data: {
        displayConsent: false,
        displayConsentRevokedAt: new Date(),
      },
    });
    return { success: true };
  } catch (error) {
    console.error("[revokeFeedbackConsent]", error);
    return { success: false, error: "Não foi possível revogar o consentimento agora." };
  }
}

/** Checa se o usuário logado deve ver o pedido de feedback (>= 5 documentos, ainda sem resposta). */
export async function shouldShowFeedbackPrompt(): Promise<{
  show: boolean;
  documentsGenerated: number;
}> {
  const dbUser = await getAuthenticatedDbUser();
  if (!dbUser) return { show: false, documentsGenerated: 0 };
  const documentsGenerated = await prisma.patientExam.count({
    where: { source: "AI_GENERATED", patient: { userId: dbUser.id } },
  });
  const show = await shouldPromptFeedbackForUser(dbUser.id);
  return { show, documentsGenerated };
}
