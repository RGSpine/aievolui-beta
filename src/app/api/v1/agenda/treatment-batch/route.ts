import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { serializeSuggestedSlots } from "@/lib/api-v1/serialize-appointment";
import { requireApiV1IntraUser } from "@/lib/intra-user/patient-access";
import { canUseAgendaIntake } from "@/lib/plan-limits";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";
import {
  generateTreatmentPlanAppointmentsForUser,
  listTreatmentPlanBatchCandidatesForUser,
} from "@/server/services/appointment-batch";

function planBlocked() {
  return apiV1Error(
    "PLAN_REQUIRED",
    "Geração em lote de tratamento/plano exige plano Profissional ou superior.",
    403,
  );
}

/** Lista pacotes com sessões pendentes sem horário (Starter+). */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_READ_RATE_LIMIT,
    "api/v1/agenda/treatment-batch",
  );
  if (!auth.ok) return auth.response;

  if (
    !canUseAgendaIntake(
      auth.ctx.dbUser.plan,
      auth.ctx.email,
      auth.ctx.dbUser.isInfluencer,
    )
  ) {
    return planBlocked();
  }

  const intra = await requireApiV1IntraUser(
    request,
    auth.ctx.dbUser.id,
    auth.ctx.dbUser.plan,
  );
  if (!intra.ok) {
    return apiV1Error("PROFILE_REQUIRED", intra.error, 403);
  }

  const patientId = request.nextUrl.searchParams.get("patientId")?.trim() || undefined;
  const result = await listTreatmentPlanBatchCandidatesForUser(
    auth.ctx.dbUser.id,
    patientId,
  );
  if (!result.success) {
    return apiV1Error("BATCH_LIST_FAILED", result.error, 400);
  }

  return apiV1Ok({
    candidates: (result.data ?? []).map((c) => ({
      purchaseId: c.purchaseId,
      patientId: c.patientId,
      patientName: c.patientName,
      serviceName: c.serviceName,
      purchasedAt: c.purchasedAt.toISOString(),
      agreedPriceCents: c.agreedPriceCents,
      sessionCountTotal: c.sessionCountTotal,
      schedulableCount: c.schedulableCount,
      schedulableValueCents: c.schedulableValueCents,
      sessions: c.sessions.map((s) => ({
        id: s.id,
        sequence: s.sequence,
        allocatedPriceCents: s.allocatedPriceCents,
      })),
    })),
  });
}

/** Gera marcações a partir de um pacote (uma por sessão pendente). */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/agenda/treatment-batch:create",
  );
  if (!auth.ok) return auth.response;

  if (
    !canUseAgendaIntake(
      auth.ctx.dbUser.plan,
      auth.ctx.email,
      auth.ctx.dbUser.isInfluencer,
    )
  ) {
    return planBlocked();
  }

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

  const result = await generateTreatmentPlanAppointmentsForUser(auth.ctx.dbUser.id, body);
  if (!result.success) {
    return apiV1Error(
      result.suggestedSlots ? "SCHEDULE_CONFLICT" : "BATCH_CREATE_FAILED",
      result.error,
      result.suggestedSlots ? 409 : 400,
      result.suggestedSlots
        ? { suggestedSlots: serializeSuggestedSlots(result.suggestedSlots) }
        : undefined,
    );
  }

  return apiV1Ok({
    createdIds: result.data?.createdIds ?? [],
    createdCount: result.data?.createdCount ?? 0,
    firstStartAt: result.data?.firstStartAt?.toISOString() ?? null,
    lastStartAt: result.data?.lastStartAt?.toISOString() ?? null,
  });
}
