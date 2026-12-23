"use server";

/**
 * Server Actions admin de prova social (métricas agregadas + moderação de
 * depoimentos). Toda action exige `ADMIN` (`getCurrentAdmin`), como no CRM e
 * no Marketing.
 */

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentAdmin } from "@/app/actions/admin";
import {
  getPlatformUsageMetrics,
  type PlatformUsageMetrics,
} from "@/lib/analytics/platform-metrics";
import { getAdminSocialProofView } from "@/lib/feedback/public-data";

async function requireAdmin(): Promise<
  | { ok: true; email: string | null }
  | { ok: false; error: string }
> {
  const admin = await getCurrentAdmin();
  if (!admin.success || !admin.isAdmin) {
    return { ok: false, error: "Acesso negado. Apenas administradores." };
  }
  return { ok: true, email: admin.user?.email ?? null };
}

export type AdminFeedbackItem = {
  id: string;
  userId: string;
  userName: string | null;
  userEmail: string | null;
  profession: string | null;
  city: string | null;
  rating: number;
  comment: string | null;
  displayConsent: boolean;
  displayConsentAt: string | null;
  displayConsentRevokedAt: string | null;
  status: string;
  approvedAt: string | null;
  approvedBy: string | null;
  createdAt: string;
};

export type AdminSocialProofPayload = {
  metrics: PlatformUsageMetrics;
  pendingCount: number;
  approvedCount: number;
  revokedCount: number;
  feedback: AdminFeedbackItem[];
};

export type AdminSocialProofResult =
  | { success: true; data: AdminSocialProofPayload }
  | { success: false; error: string };

/** Visão do painel admin: métricas agregadas + todos os feedbacks + contadores. */
export async function getAdminSocialProof(): Promise<AdminSocialProofResult> {
  const auth = await requireAdmin();
  if (!auth.ok) return { success: false, error: auth.error };

  try {
    const view = await getAdminSocialProofView();
    const rows = await prisma.userFeedback.findMany({
      orderBy: [{ createdAt: "desc" }],
      take: 200,
      select: {
        id: true,
        userId: true,
        rating: true,
        comment: true,
        profession: true,
        city: true,
        displayConsent: true,
        displayConsentAt: true,
        displayConsentRevokedAt: true,
        status: true,
        approvedAt: true,
        approvedBy: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    });

    return {
      success: true,
      data: {
        metrics: view.metrics,
        pendingCount: view.pendingCount,
        approvedCount: view.approvedCount,
        revokedCount: view.revokedCount,
        feedback: rows.map((r) => ({
          id: r.id,
          userId: r.userId,
          userName: r.user?.name ?? null,
          userEmail: r.user?.email ?? null,
          profession: r.profession,
          city: r.city,
          rating: r.rating,
          comment: r.comment,
          displayConsent: r.displayConsent,
          displayConsentAt: r.displayConsentAt?.toISOString() ?? null,
          displayConsentRevokedAt: r.displayConsentRevokedAt?.toISOString() ?? null,
          status: r.status,
          approvedAt: r.approvedAt?.toISOString() ?? null,
          approvedBy: r.approvedBy,
          createdAt: r.createdAt.toISOString(),
        })),
      },
    };
  } catch (error) {
    console.error("[getAdminSocialProof]", error);
    return { success: false, error: "Erro ao carregar prova social." };
  }
}

const ModerateSchema = z.object({
  id: z.string().min(1),
  decision: z.enum(["approve", "reject"]),
});

/**
 * Aprova ou rejeita um depoimento. Aprovar NÃO dispensa o consentimento:
 * o site só exibe `status=APPROVED AND displayConsent AND not revoked`.
 */
export async function moderateFeedback(
  raw: unknown,
): Promise<{ success: true } | { success: false; error: string }> {
  const auth = await requireAdmin();
  if (!auth.ok) return { success: false, error: auth.error };

  const parsed = ModerateSchema.safeParse(raw);
  if (!parsed.success) return { success: false, error: "Dados inválidos." };

  try {
    if (parsed.data.decision === "approve") {
      await prisma.userFeedback.update({
        where: { id: parsed.data.id },
        data: {
          status: "APPROVED",
          approvedAt: new Date(),
          approvedBy: auth.email,
        },
      });
    } else {
      await prisma.userFeedback.update({
        where: { id: parsed.data.id },
        data: {
          status: "REJECTED",
          approvedAt: null,
          approvedBy: auth.email,
        },
      });
    }
    return { success: true };
  } catch (error) {
    console.error("[moderateFeedback]", error);
    return { success: false, error: "Não foi possível moderar o depoimento." };
  }
}

/** Apenas as métricas agregadas (atalho para admin/endpoint). */
export async function getAdminPlatformMetrics(): Promise<
  { success: true; metrics: PlatformUsageMetrics } | { success: false; error: string }
> {
  const auth = await requireAdmin();
  if (!auth.ok) return { success: false, error: auth.error };
  try {
    return { success: true, metrics: await getPlatformUsageMetrics() };
  } catch (error) {
    console.error("[getAdminPlatformMetrics]", error);
    return { success: false, error: "Erro ao calcular métricas." };
  }
}
