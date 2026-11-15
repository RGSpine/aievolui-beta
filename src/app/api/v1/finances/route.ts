import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import {
  createFinancialTransaction,
  getFinanceAccess,
  getFinancePeriodReport,
  listFinancialTransactions,
} from "@/app/actions/clinic-finances";
import { resolveFinancePeriod } from "@/lib/finance/period";
import { OFFICE_FINANCE_PLAN_ERROR } from "@/lib/office-finance-access";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

const PresetSchema = z.enum(["DAY", "WEEK", "MONTH", "QUARTER", "SEMESTER", "YEAR"]);

const CreateSchema = z.object({
  kind: z.enum(["INCOME", "EXPENSE"]),
  amountCents: z.number().int().positive(),
  method: z.enum(["PIX", "CASH", "CARD", "TRANSFER", "OTHER"]),
  description: z.string().max(2000).optional(),
  patientId: z.string().min(1).optional(),
  category: z.string().max(120).optional(),
  source: z.enum(["MANUAL", "AGENT"]).optional(),
  /** ISO com offset. O agente confirma no meio-dia de São Paulo da data sugerida. */
  occurredAt: z.string().min(10).max(40).optional(),
});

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

/** Caixa do mês: papel, relatório e lançamentos. */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_READ_RATE_LIMIT, "api/v1/finances");
  if (!auth.ok) return auth.response;

  const preset = PresetSchema.safeParse(request.nextUrl.searchParams.get("preset") ?? "MONTH");
  if (!preset.success) {
    return apiV1Error("INVALID_PERIOD", "Período inválido.", 400);
  }

  const access = await getFinanceAccess();
  if (!access.success || !access.data) {
    return financeError(access.success ? "Acesso financeiro indisponível." : access.error);
  }

  const period = resolveFinancePeriod({ preset: preset.data, offset: 0 });
  let report = null;
  if (access.data.role === "ADMIN") {
    const result = await getFinancePeriodReport({ preset: preset.data });
    if (!result.success || !result.data) {
      return financeError(result.success ? "Relatório indisponível." : result.error);
    }
    report = result.data;
  }

  const endInclusive = new Date(period.endUtc.getTime() - 1).toISOString();
  const listed = await listFinancialTransactions({
    start: period.startUtc.toISOString(),
    end: endInclusive,
  });
  if (!listed.success || !listed.data) {
    return financeError(listed.success ? "Extrato indisponível." : listed.error);
  }

  return apiV1Ok({
    access: access.data,
    periodLabel: period.label,
    report,
    transactions: listed.data.map((row) => ({
      ...row,
      occurredAt: row.occurredAt.toISOString(),
    })),
  });
}

/** Lançamento manual (entrada exige paciente; despesa só administrador). */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_WRITE_RATE_LIMIT, "api/v1/finances");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error("INVALID_INPUT", parsed.error.issues.map((issue) => issue.message).join(" "), 400);
  }

  const occurredAt = parsed.data.occurredAt ? new Date(parsed.data.occurredAt) : new Date();
  if (Number.isNaN(occurredAt.getTime())) {
    return apiV1Error("INVALID_INPUT", "Data do lançamento inválida.", 400);
  }

  const created = await createFinancialTransaction({
    ...parsed.data,
    occurredAt: occurredAt.toISOString(),
    source: parsed.data.source ?? "MANUAL",
    expenseNature: parsed.data.kind === "EXPENSE" ? "VARIABLE" : undefined,
  });
  if (!created.success || !created.data) {
    return financeError(created.success ? "Não foi possível lançar." : created.error);
  }
  return apiV1Ok(created.data);
}
