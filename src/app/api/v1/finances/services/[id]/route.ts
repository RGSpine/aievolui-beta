import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { deleteProfessionalService } from "@/app/actions/clinic-finances";
import { OFFICE_FINANCE_PLAN_ERROR } from "@/lib/office-finance-access";
import { API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

const ParamsSchema = z.object({ id: z.string().min(1) });

function financeError(message: string, fallback = 400) {
  if (message === OFFICE_FINANCE_PLAN_ERROR || message.includes("Premium")) {
    return apiV1Error("PLAN_REQUIRED", message, 403);
  }
  if (message.includes("Não autenticado")) {
    return apiV1Error("UNAUTHORIZED", message, 401);
  }
  if (message.includes("perfil") || message.includes("administrador") || message.includes("Membros")) {
    return apiV1Error("FORBIDDEN", message, 403);
  }
  return apiV1Error("FINANCE_FAILED", message, fallback);
}

/** Remove serviço sem vendas (ADMIN). Com vendas, desative no catálogo. */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiV1Auth(request, API_V1_WRITE_RATE_LIMIT, "api/v1/finances/services/delete");
  if (!auth.ok) return auth.response;

  const params = ParamsSchema.safeParse(await context.params);
  if (!params.success) {
    return apiV1Error("INVALID_INPUT", "Serviço inválido.", 400);
  }

  const deleted = await deleteProfessionalService({ id: params.data.id });
  if (!deleted.success) {
    return financeError(deleted.error);
  }
  return apiV1Ok({ id: params.data.id });
}
