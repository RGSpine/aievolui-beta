import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok } from "@/lib/api-v1/response";
import { registerMarketplacePatient } from "@/app/actions/marketplace-patient-auth";
import { enforceRateLimit, SIGNUP_RATE_LIMIT } from "@/lib/rate-limit";

export const maxDuration = 60;

/** Cadastro de paciente no app (mesma regra da web: Metro/cadastro-paciente). */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const email =
    typeof body === "object" && body && "email" in body
      ? String((body as { email?: unknown }).email ?? "").trim().toLowerCase()
      : "";
  const rl = await enforceRateLimit(`api/v1/patient/signup:${email || "anon"}`, SIGNUP_RATE_LIMIT);
  if (!rl.allowed) {
    return apiV1Error("RATE_LIMITED", `Muitas tentativas. Tente em ${rl.resetIn}s.`, 429);
  }

  const result = await registerMarketplacePatient(body);
  if (!result.success) {
    return apiV1Error("SIGNUP_FAILED", result.error, 400);
  }
  return apiV1Ok({ redirectTo: result.redirectTo });
}
