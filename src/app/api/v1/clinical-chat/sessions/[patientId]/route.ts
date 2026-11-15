import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { requireApiV1IntraUser } from "@/lib/intra-user/patient-access";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";
import {
  clearClinicalChatSessionForApi,
  getClinicalChatSessionForApi,
} from "@/server/services/clinical-chat-api";

const PatientIdSchema = z.string().uuid();

function chatUser(auth: {
  ctx: {
    email: string | null;
    dbUser: { id: string; plan: string | null; isInfluencer: boolean };
  };
}) {
  return {
    id: auth.ctx.dbUser.id,
    plan: auth.ctx.dbUser.plan,
    email: auth.ctx.email,
    isInfluencer: auth.ctx.dbUser.isInfluencer,
  };
}

/** Histórico da conversa com a Ester para um paciente. */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ patientId: string }> },
) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_READ_RATE_LIMIT,
    "api/v1/clinical-chat/session",
  );
  if (!auth.ok) return auth.response;

  const { patientId: rawId } = await context.params;
  const patientId = PatientIdSchema.safeParse(rawId);
  if (!patientId.success) {
    return apiV1Error("INVALID_PATIENT", "Identificador de paciente inválido.", 400);
  }

  const intra = await requireApiV1IntraUser(
    request,
    auth.ctx.dbUser.id,
    auth.ctx.dbUser.plan,
  );
  if (!intra.ok) {
    return apiV1Error("PROFILE_REQUIRED", intra.error, 403);
  }

  const result = await getClinicalChatSessionForApi(
    chatUser(auth),
    intra.activeIntraUser,
    patientId.data,
  );
  if (!result.ok) {
    return apiV1Error(result.code, result.error, result.status);
  }

  return apiV1Ok({
    patient: result.patient,
    messages: result.messages,
    sessionId: result.sessionId,
    meta: result.meta,
  });
}

/** Apaga a thread (nova conversa). */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ patientId: string }> },
) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/clinical-chat/session",
  );
  if (!auth.ok) return auth.response;

  const { patientId: rawId } = await context.params;
  const patientId = PatientIdSchema.safeParse(rawId);
  if (!patientId.success) {
    return apiV1Error("INVALID_PATIENT", "Identificador de paciente inválido.", 400);
  }

  const intra = await requireApiV1IntraUser(
    request,
    auth.ctx.dbUser.id,
    auth.ctx.dbUser.plan,
  );
  if (!intra.ok) {
    return apiV1Error("PROFILE_REQUIRED", intra.error, 403);
  }

  const result = await clearClinicalChatSessionForApi(
    chatUser(auth),
    intra.activeIntraUser,
    patientId.data,
  );
  if (!result.ok) {
    return apiV1Error(result.code, result.error, result.status);
  }

  return apiV1Ok({ cleared: true });
}
