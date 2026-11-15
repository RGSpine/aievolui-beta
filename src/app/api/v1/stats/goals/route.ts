import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import {
  deleteGoalTypeForUser,
  upsertGoalForUser,
} from "@/lib/stats/goals-for-user";
import { API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

const UpsertSchema = z.object({
  target: z.number().int().min(1).max(9999),
  type: z.enum(["WEEKLY", "MONTHLY"]),
});

const DeleteSchema = z.object({
  type: z.enum(["WEEKLY", "MONTHLY"]),
});

function requireStarterPlus(plan: string) {
  if (plan !== "PROFISSIONAL" && plan !== "PREMIUM") {
    return apiV1Error(
      "PLAN_REQUIRED",
      "Metas de volume estão disponíveis a partir do plano Profissional.",
      403,
    );
  }
  return null;
}

/** Define ou atualiza meta semanal/mensal (Profissional+). */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_WRITE_RATE_LIMIT, "api/v1/stats/goals");
  if (!auth.ok) return auth.response;
  const gated = requireStarterPlus(auth.ctx.effectivePlan);
  if (gated) return gated;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }
  const parsed = UpsertSchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error("INVALID_INPUT", parsed.error.issues.map((i) => i.message).join(" "), 400);
  }

  const goal = await upsertGoalForUser(auth.ctx.dbUser.id, parsed.data.target, parsed.data.type);
  return apiV1Ok({ goal });
}

/** Remove meta por tipo (Profissional+). */
export async function DELETE(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_WRITE_RATE_LIMIT, "api/v1/stats/goals/delete");
  if (!auth.ok) return auth.response;
  const gated = requireStarterPlus(auth.ctx.effectivePlan);
  if (gated) return gated;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }
  const parsed = DeleteSchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error("INVALID_INPUT", parsed.error.issues.map((i) => i.message).join(" "), 400);
  }

  await deleteGoalTypeForUser(auth.ctx.dbUser.id, parsed.data.type);
  return apiV1Ok({ type: parsed.data.type });
}
