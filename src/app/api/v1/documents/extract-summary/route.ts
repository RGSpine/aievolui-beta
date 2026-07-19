import type { NextRequest } from "next/server";
import { extractClinicalSummaryFromPatientEvolutions } from "@/app/actions/generated-documents";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { DOCUMENT_GENERATION_RATE_LIMIT } from "@/lib/rate-limit";
import { requireApiV1IntraUser } from "@/lib/intra-user/patient-access";

/** Extrai texto-base das evoluções do paciente para o tipo de documento. */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    DOCUMENT_GENERATION_RATE_LIMIT,
    "api/v1/documents:extract-summary",
  );
  if (!auth.ok) return auth.response;

  const intra = await requireApiV1IntraUser(
    request,
    auth.ctx.dbUser.id,
    auth.ctx.dbUser.plan,
  );
  if (!intra.ok) {
    return apiV1Error("PROFILE_REQUIRED", intra.error, 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const user = {
    id: auth.ctx.dbUser.id,
    plan: auth.ctx.dbUser.plan,
    email: auth.ctx.dbUser.email,
    sessionEmail: auth.ctx.email,
    isInfluencer: auth.ctx.dbUser.isInfluencer,
    name: auth.ctx.dbUser.name,
  };

  const result = await extractClinicalSummaryFromPatientEvolutions(body, user, {
    activeIntraUser: intra.activeIntraUser,
  });
  if ("error" in result) {
    return apiV1Error("DOCUMENT_EXTRACT_FAILED", result.error, 400);
  }

  return apiV1Ok({ body: result.body });
}
