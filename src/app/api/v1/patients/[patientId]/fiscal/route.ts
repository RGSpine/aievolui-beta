import type { NextRequest } from "next/server";
import {
  getPatientFiscalSummary,
  updatePatientFiscalData,
} from "@/app/actions/fiscal-profile";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { updatePatientFiscalSchema } from "@/lib/fiscal/validation";
import { OFFICE_FINANCE_PLAN_ERROR } from "@/lib/office-finance-access";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

type RouteParams = { params: Promise<{ patientId: string }> };

function fiscalError(message: string) {
  if (message === OFFICE_FINANCE_PLAN_ERROR || message.includes("Premium")) {
    return apiV1Error("PLAN_REQUIRED", message, 403);
  }
  if (message.includes("Não autenticado")) {
    return apiV1Error("UNAUTHORIZED", message, 401);
  }
  if (
    message.includes("perfil") ||
    message.includes("administrador") ||
    message.includes("Acesso restrito")
  ) {
    return apiV1Error("FORBIDDEN", message, 403);
  }
  if (message.includes("não encontrado")) {
    return apiV1Error("NOT_FOUND", message, 404);
  }
  return apiV1Error("FISCAL_FAILED", message, 400);
}

/** Resumo fiscal do paciente (CPFs mascarados + consentimento). ADMIN. */
export async function GET(request: NextRequest, { params }: RouteParams) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_READ_RATE_LIMIT,
    "api/v1/patients/fiscal",
  );
  if (!auth.ok) return auth.response;

  const { patientId } = await params;
  if (!patientId?.trim()) {
    return apiV1Error("INVALID_ID", "ID de paciente inválido.", 400);
  }

  const result = await getPatientFiscalSummary(patientId);
  if (!result.success || !result.data) {
    return fiscalError(result.success ? "Dados fiscais indisponíveis." : result.error);
  }

  return apiV1Ok(result.data);
}

/** Atualiza CPF / pagador / consentimento fiscal do paciente. ADMIN. */
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/patients/fiscal/patch",
  );
  if (!auth.ok) return auth.response;

  const { patientId } = await params;
  if (!patientId?.trim()) {
    return apiV1Error("INVALID_ID", "ID de paciente inválido.", 400);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const parsed = updatePatientFiscalSchema.safeParse({
    ...(typeof body === "object" && body ? body : {}),
    patientId,
  });
  if (!parsed.success) {
    return apiV1Error(
      "INVALID_INPUT",
      parsed.error.issues.map((i) => i.message).join(" "),
      400,
    );
  }

  const updated = await updatePatientFiscalData(parsed.data);
  if (!updated.success) {
    return fiscalError(updated.error);
  }

  const summary = await getPatientFiscalSummary(patientId);
  if (!summary.success || !summary.data) {
    return apiV1Ok({ saved: true });
  }
  return apiV1Ok(summary.data);
}
