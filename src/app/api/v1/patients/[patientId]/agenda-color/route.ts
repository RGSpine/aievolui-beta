import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { requireApiV1IntraUser } from "@/lib/intra-user/patient-access";
import { buildPatientScopeWhere } from "@/lib/intra-user/patient-scope";
import {
  normalizePatientAgendaColorInput,
  resolvePatientAgendaColor,
} from "@/lib/patient-agenda-color";
import { prisma } from "@/lib/prisma";
import { API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

type RouteParams = { params: Promise<{ patientId: string }> };

const BodySchema = z.object({
  agendaColor: z.string().nullable(),
});

/** Define ou limpa a cor do paciente na agenda. */
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/patients/agenda-color",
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
    return apiV1Error("INVALID_INPUT", "Cor inválida.", 400);
  }

  let normalized: string | null = null;
  if (parsed.data.agendaColor != null && parsed.data.agendaColor.trim() !== "") {
    normalized = normalizePatientAgendaColorInput(parsed.data.agendaColor);
    if (!normalized) {
      return apiV1Error(
        "INVALID_INPUT",
        "Cor inválida. Escolha uma cor da paleta ou use automática.",
        400,
      );
    }
  }

  const updated = await prisma.patient.updateMany({
    where: {
      ...buildPatientScopeWhere({
        tenantId: auth.ctx.dbUser.id,
        activeIntraUser: intra.activeIntraUser,
      }),
      id: patientId,
    },
    data: { agendaColor: normalized },
  });
  if (updated.count === 0) {
    return apiV1Error("NOT_FOUND", "Paciente não encontrado.", 404);
  }

  return apiV1Ok({
    agendaColor: normalized,
    resolvedAgendaColor: resolvePatientAgendaColor(patientId, normalized),
  });
}
