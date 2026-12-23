import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { requirePatientApi } from "@/lib/b2c/patient-api-guard";
import { addHealthJournalEntry } from "@/app/actions/b2c-health";
import { API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  const auth = await requirePatientApi(API_V1_WRITE_RATE_LIMIT, "api/v1/patient/journal", {
    scope: "LOG_JOURNAL",
  });
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const text =
    typeof body === "object" && body && "body" in body
      ? (body as { body?: unknown }).body
      : undefined;

  const result = await addHealthJournalEntry({
    body: text,
    healthProfileId: auth.ctx.healthProfileId,
  });
  if (!result.success) {
    return apiV1Error("JOURNAL_FAILED", result.error, 400);
  }
  return apiV1Ok({ entries: result.entries });
}
