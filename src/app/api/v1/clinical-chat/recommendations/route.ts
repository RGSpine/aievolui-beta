import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok, requireApiV1AiAuth } from "@/lib/api-v1/response";
import { canUsePatientClinicalChat } from "@/lib/plan-limits";
import { ESTER_PREMIUM_ERROR } from "@/lib/clinical-chat/ester-branding";
import { runClinicalRecommendations } from "@/lib/clinical-chat/run-clinical-recommendations";
import { enforceRateLimit, CLINICAL_RECOMMENDATIONS_RATE_LIMIT } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

const QuerySchema = z.object({
  refresh: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => value === "true"),
});

/** Indicações proativas (artigos) para o profissional Premium. */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1AiAuth(request, "api/v1/clinical-chat/recommendations");
  if (!auth.ok) return auth.response;

  if (
    !canUsePatientClinicalChat(
      auth.ctx.dbUser.plan,
      auth.ctx.email,
      auth.ctx.dbUser.isInfluencer,
    )
  ) {
    return apiV1Error("PLAN_REQUIRED", ESTER_PREMIUM_ERROR, 403);
  }

  const parsedQuery = QuerySchema.safeParse({
    refresh: request.nextUrl.searchParams.get("refresh") ?? undefined,
  });
  const refresh = parsedQuery.success ? parsedQuery.data.refresh : false;

  if (refresh && auth.ctx.email) {
    const rl = await enforceRateLimit(
      `clinical-recommendations:${auth.ctx.email.toLowerCase()}`,
      CLINICAL_RECOMMENDATIONS_RATE_LIMIT,
    );
    if (!rl.allowed) {
      return apiV1Error(
        "RATE_LIMITED",
        `Muitas atualizações. Tente novamente em ${rl.resetIn}s.`,
        429,
      );
    }
  }

  try {
    const result = await runClinicalRecommendations(auth.ctx.dbUser.id, { refresh });
    if (!result.ok) {
      return apiV1Error(result.code, result.message, 400);
    }
    return apiV1Ok(result.data);
  } catch (error) {
    logger.error("API v1 clinical recommendations falhou", {
      feature: "clinical-chat-recommendations",
      error: error instanceof Error ? error.message : String(error),
    });
    return apiV1Error("RECOMMENDATIONS_FAILED", "Não foi possível carregar as indicações.", 500);
  }
}
