import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { buildApiUserProfile } from "@/server/services/user-profile";
import {
  updateProfessionalProfileForUser,
  updateProfessionalProfileSchema,
} from "@/lib/profile/update-professional-profile";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";
import { effectivePlanForFeatures } from "@/lib/plan-limits";

/** Perfil + plano do usuário autenticado (web cookie ou Bearer mobile/desktop). */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_READ_RATE_LIMIT, "api/v1/me");
  if (!auth.ok) {
    return auth.response;
  }

  return apiV1Ok(await buildApiUserProfile(auth.ctx));
}

/** Atualiza dados profissionais (nome, telefone, conselho, endereço). */
export async function PATCH(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_WRITE_RATE_LIMIT, "api/v1/me/patch");
  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }
  const parsed = updateProfessionalProfileSchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error(
      "INVALID_INPUT",
      parsed.error.issues.map((issue) => issue.message).join(" "),
      400,
    );
  }

  await updateProfessionalProfileForUser(auth.ctx.dbUser.id, parsed.data);

  const dbUser = await prisma.user.findUnique({
    where: { id: auth.ctx.dbUser.id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      isBlocked: true,
      plan: true,
      isInfluencer: true,
      stripeSubscriptionId: true,
      basicoCheckoutRequired: true,
      currentPeriodEnd: true,
      profession: true,
      phone: true,
      councilType: true,
      councilNumber: true,
      officeAddress: true,
      clinicLogoUrl: true,
    },
  });
  if (!dbUser) {
    return apiV1Error("NOT_FOUND", "Usuário não encontrado.", 404);
  }

  return apiV1Ok(
    await buildApiUserProfile({
      ...auth.ctx,
      dbUser,
      effectivePlan: effectivePlanForFeatures(dbUser.plan, dbUser.isInfluencer),
    }),
  );
}
