import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { getClinicalProfileSnapshot } from "@/lib/clinical-chat/clinical-profile-snapshot";
import { buildDetailedStatsForUser } from "@/lib/stats/build-detailed-stats";
import { listGoalsWithProgressForUser } from "@/lib/stats/goals-for-user";
import { API_V1_READ_RATE_LIMIT } from "@/lib/rate-limit";

/** Resumo de atendimentos, perfil clínico e metas. */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_READ_RATE_LIMIT, "api/v1/stats");
  if (!auth.ok) return auth.response;

  const userId = auth.ctx.dbUser.id;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { createdAt: true },
  });
  if (!user) {
    return apiV1Error("NOT_FOUND", "Usuário não encontrado.", 404);
  }

  const [detailed, clinical, goals] = await Promise.all([
    buildDetailedStatsForUser(userId, user.createdAt),
    getClinicalProfileSnapshot(userId),
    listGoalsWithProgressForUser(userId),
  ]);

  const plan = auth.ctx.effectivePlan;
  const starterPlus = plan === "PROFISSIONAL" || plan === "PREMIUM";

  return apiV1Ok({
    plan,
    starterPlus,
    detailed,
    clinical: {
      topTags: clinical.topTags,
      totalTags: clinical.totalTags,
      mostFrequentTag: clinical.mostFrequentTag,
      monthTagCount: clinical.monthTagCount,
    },
    goals: starterPlus ? goals : [],
  });
}
