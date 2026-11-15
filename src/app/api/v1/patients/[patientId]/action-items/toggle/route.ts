import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import {
  toggleProfessionalActionItemInScope,
} from "@/lib/evolution/toggle-professional-action-item";
import { requireApiV1IntraUser } from "@/lib/intra-user/patient-access";
import { API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

type RouteParams = { params: Promise<{ patientId: string }> };

const BodySchema = z.object({
  itemIndex: z.number().int().min(0),
});

/** Alterna conclusão de um ponto de ação da evolução mais recente. */
export async function POST(request: NextRequest, { params }: RouteParams) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/patients/action-items/toggle",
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

  const { patientId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error(
      "INVALID_INPUT",
      parsed.error.issues.map((i) => i.message).join(" "),
      400,
    );
  }

  const result = await toggleProfessionalActionItemInScope(
    {
      tenantId: auth.ctx.dbUser.id,
      activeIntraUser: intra.activeIntraUser,
      denied: false,
    },
    patientId,
    parsed.data.itemIndex,
  );

  if (!result.success) {
    if (result.error.includes("perfil")) {
      return apiV1Error("PROFILE_REQUIRED", result.error, 403);
    }
    if (result.error.includes("acesso negado") || result.error.includes("não encontrada")) {
      return apiV1Error("NOT_FOUND", result.error, 404);
    }
    return apiV1Error("TOGGLE_FAILED", result.error, 400);
  }

  return apiV1Ok({
    items: result.items.map((item) => ({
      label: item.label,
      completed: item.completed === true,
      type: item.type ?? null,
      priority: item.priority ?? null,
    })),
  });
}
