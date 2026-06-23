import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { AI_GENERATION_RATE_LIMIT } from "@/lib/rate-limit";
import { processAgendaIntakeForUser } from "@/server/services/agenda-intake";

export const maxDuration = 300;

/** Agendar por áudio ou foto (intake IA). */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    AI_GENERATION_RATE_LIMIT,
    "api/v1/agenda:intake",
  );
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiV1Error("INVALID_FORM", "FormData inválido.", 400);
  }

  const user = {
    id: auth.ctx.dbUser.id,
    plan: auth.ctx.dbUser.plan,
    email: auth.ctx.dbUser.email,
    sessionEmail: auth.ctx.email,
    isInfluencer: auth.ctx.dbUser.isInfluencer,
  };

  const result = await processAgendaIntakeForUser(user, formData);
  if (!result.ok) {
    const code =
      result.status === 403
        ? "PLAN_LIMIT"
        : result.status === 422
          ? "AGENDA_INTAKE_AMBIGUOUS"
          : "AGENDA_INTAKE_FAILED";
    return apiV1Error(code, result.error, result.status, {
      summary: result.summary ?? null,
      confidenceOverall: result.confidenceOverall ?? null,
    });
  }

  return apiV1Ok({
    created: result.created,
    errors: result.errors,
    newPatientNames: result.newPatientNames,
    issues: result.issues,
    summary: result.summary,
    confidenceOverall: result.confidenceOverall,
  });
}
