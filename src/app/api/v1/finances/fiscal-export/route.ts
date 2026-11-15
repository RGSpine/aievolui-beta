import type { NextRequest } from "next/server";
import {
  exportReceitaSaudeCsv,
  listFiscalTransactions,
} from "@/app/actions/fiscal-export";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import { fiscalExportBatchSchema } from "@/lib/fiscal/validation";
import { OFFICE_FINANCE_PLAN_ERROR } from "@/lib/office-finance-access";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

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
  if (message.includes("Muitas exportações")) {
    return apiV1Error("RATE_LIMITED", message, 429);
  }
  return apiV1Error("FISCAL_EXPORT_FAILED", message, 400);
}

/**
 * Lista lançamentos do período com status fiscal (`?start=&end=` ISO).
 * ADMIN — Receita Saúde / NFS-e (emissão NFS-e permanece na web).
 */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_READ_RATE_LIMIT,
    "api/v1/finances/fiscal-export",
  );
  if (!auth.ok) return auth.response;

  const startRaw = request.nextUrl.searchParams.get("start")?.trim();
  const endRaw = request.nextUrl.searchParams.get("end")?.trim();
  if (!startRaw || !endRaw) {
    return apiV1Error("INVALID_QUERY", "Informe start e end (ISO).", 400);
  }

  const listed = await listFiscalTransactions({ start: startRaw, end: endRaw });
  if (!listed.success || !listed.data) {
    return fiscalError(listed.success ? "Exportação indisponível." : listed.error);
  }

  return apiV1Ok({
    transactions: listed.data.map((row) => ({
      id: row.id,
      kind: row.kind,
      amountCents: row.amountCents,
      occurredAt: row.occurredAt.toISOString(),
      method: row.method,
      description: row.description,
      patientId: row.patientId,
      patientName: row.patientName,
      fiscalExportStatus: row.fiscalExportStatus,
      fiscal: {
        status: row.fiscal.status,
        missingFields: row.fiscal.missingFields,
        needsReexport: row.fiscal.needsReexport,
        canExportReceitaSaude: row.fiscal.canExportReceitaSaude,
        canPreviewNfse: row.fiscal.canPreviewNfse,
        canEmitNfse: row.fiscal.canEmitNfse,
        canCancelNfse: row.fiscal.canCancelNfse,
        nfseCancelRequested: row.fiscal.nfseCancelRequested,
        nfseDocumentStatus: row.fiscal.nfseDocumentStatus,
      },
    })),
  });
}

/** Gera CSV Receita Saúde das receitas selecionadas. */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/finances/fiscal-export/export",
  );
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }

  const parsed = fiscalExportBatchSchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error(
      "INVALID_INPUT",
      parsed.error.issues.map((i) => i.message).join(" "),
      400,
    );
  }

  const exported = await exportReceitaSaudeCsv(parsed.data);
  if (!exported.success || !exported.data) {
    return fiscalError(exported.success ? "Falha na exportação." : exported.error);
  }

  return apiV1Ok(exported.data);
}
