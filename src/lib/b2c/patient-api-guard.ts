import { apiV1Error } from "@/lib/api-v1/response";
import { requireB2cPatientContext, type B2cPatientContext } from "@/lib/b2c/patient-session";
import type { ProfileScope } from "@/lib/b2c/profile-access";
import { enforceRateLimit, type RateLimitConfig } from "@/lib/rate-limit";

export async function requirePatientApi(
  rate: RateLimitConfig,
  feature: string,
  options?: { scope?: ProfileScope },
): Promise<
  | { ok: true; ctx: B2cPatientContext }
  | { ok: false; response: ReturnType<typeof apiV1Error> }
> {
  const auth = await requireB2cPatientContext({ scope: options?.scope });
  if (!auth.ok) {
    return {
      ok: false,
      response: apiV1Error(
        auth.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN",
        auth.error,
        auth.status,
      ),
    };
  }

  const rl = await enforceRateLimit(`${feature}:${auth.ctx.authUserId}`, rate);
  if (!rl.allowed) {
    return {
      ok: false,
      response: apiV1Error("RATE_LIMITED", `Tente novamente em ${rl.resetIn}s.`, 429),
    };
  }

  return { ok: true, ctx: auth.ctx };
}
