import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { getB2cAuthUser } from "@/lib/b2c/patient-session";
import { isPlatformOwnerEmail } from "@/lib/plan-limits";
import { prisma } from "@/lib/prisma";
import { API_V1_READ_RATE_LIMIT, enforceRateLimit } from "@/lib/rate-limit";

/**
 * Diz se a sessão Bearer é de paciente (Mapa de Saúde) ou profissional.
 * Não cria ficha nem exige sessão de acesso do consultório.
 */
export async function GET(_request: NextRequest) {
  const authUser = await getB2cAuthUser();
  if (!authUser) {
    return apiV1Error("UNAUTHORIZED", "Faça login para continuar.", 401);
  }

  const rl = await enforceRateLimit(
    `api/v1/whoami:${authUser.id}`,
    API_V1_READ_RATE_LIMIT,
  );
  if (!rl.allowed) {
    return apiV1Error("RATE_LIMITED", `Tente novamente em ${rl.resetIn}s.`, 429);
  }

  const [dbUser, patient] = await Promise.all([
    prisma.user.findFirst({
      where: {
        OR: [{ authUserId: authUser.id }, { email: authUser.email ?? "" }],
      },
      select: {
        email: true,
        isInfluencer: true,
        stripeSubscriptionId: true,
      },
    }),
    prisma.patient.findUnique({
      where: { authUserId: authUser.id },
      select: { id: true },
    }),
  ]);

  const payingProfessional =
    Boolean(dbUser?.stripeSubscriptionId) ||
    Boolean(dbUser?.isInfluencer) ||
    isPlatformOwnerEmail(authUser.email ?? dbUser?.email);
  const patientMeta = authUser.user_metadata?.audience === "patient";
  const audience =
    (patientMeta || patient) && !payingProfessional ? "patient" : "professional";

  return apiV1Ok({ audience });
}
