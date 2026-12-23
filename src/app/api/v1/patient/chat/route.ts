import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { requirePatientApi } from "@/lib/b2c/patient-api-guard";
import { getPatientHealthChatMessages } from "@/app/actions/b2c-health";
import { runPatientHealthChat } from "@/lib/b2c/health-chat";
import { B2C_HEALTH_CHAT_RATE_LIMIT, healthChatMessageSchema } from "@/lib/b2c/schemas";
import { firstZodError } from "@/lib/marketplace/schemas";
import { API_V1_READ_RATE_LIMIT } from "@/lib/rate-limit";

export const maxDuration = 90;

export async function GET() {
  const auth = await requirePatientApi(API_V1_READ_RATE_LIMIT, "api/v1/patient/chat");
  if (!auth.ok) return auth.response;

  const result = await getPatientHealthChatMessages({
    healthProfileId: auth.ctx.healthProfileId,
  });
  if (!result.success) {
    return apiV1Error("PATIENT_CHAT_FAILED", result.error, 401);
  }
  return apiV1Ok({ messages: result.messages });
}

export async function POST(request: NextRequest) {
  const auth = await requirePatientApi(B2C_HEALTH_CHAT_RATE_LIMIT, "api/v1/patient/chat", {
    scope: "INTAKE",
  });
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const parsed = healthChatMessageSchema.safeParse({
    ...(typeof body === "object" && body ? body : {}),
    healthProfileId: auth.ctx.healthProfileId,
  });
  if (!parsed.success) {
    return apiV1Error("INVALID_INPUT", firstZodError(parsed.error), 400);
  }

  const result = await runPatientHealthChat({
    healthProfileId: auth.ctx.healthProfileId,
    userText: parsed.data.text,
  });
  if (!result.success) {
    return apiV1Error("PATIENT_CHAT_FAILED", result.error, 422);
  }

  return apiV1Ok({
    reply: result.reply,
    messages: result.messages,
    citations: result.citations,
    evidenceSearchUsed: result.evidenceSearchUsed,
    professionalSuggestions: result.professionalSuggestions,
    conclusions: result.conclusions,
  });
}
