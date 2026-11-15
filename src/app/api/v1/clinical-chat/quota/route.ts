import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { API_V1_READ_RATE_LIMIT } from "@/lib/rate-limit";
import { getClinicalChatQuotaForApi } from "@/server/services/clinical-chat-api";

/** Cota mensal de buscas de evidência (PubMed/Perplexity) do chat clínico. */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_READ_RATE_LIMIT,
    "api/v1/clinical-chat/quota",
  );
  if (!auth.ok) return auth.response;

  const result = await getClinicalChatQuotaForApi({
    id: auth.ctx.dbUser.id,
    plan: auth.ctx.dbUser.plan,
    email: auth.ctx.email,
    isInfluencer: auth.ctx.dbUser.isInfluencer,
  });
  if (!result.ok) {
    return apiV1Error(result.code, result.error, result.status);
  }

  return apiV1Ok({ quota: result.quota });
}
