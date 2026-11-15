import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import {
  createPatientPurchase,
  listPatientPurchases,
} from "@/app/actions/clinic-finances";
import { OFFICE_FINANCE_PLAN_ERROR } from "@/lib/office-finance-access";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

const Schema = z.object({
  patientId: z.string().min(1),
  professionalServiceId: z.string().min(1),
  type: z.enum(["SINGLE", "PACKAGE"]),
  agreedPriceCents: z.number().int().min(0),
  sessionCountTotal: z.number().int().min(1).optional(),
  registerIncomePayment: z.boolean().optional(),
  paymentMethod: z.enum(["PIX", "CASH", "CARD", "TRANSFER", "OTHER"]).optional(),
  paymentDescription: z.string().max(500).optional(),
});

function financeError(message: string) {
  if (message === OFFICE_FINANCE_PLAN_ERROR || message.includes("Premium")) {
    return apiV1Error("PLAN_REQUIRED", message, 403);
  }
  if (message.includes("Não autenticado")) {
    return apiV1Error("UNAUTHORIZED", message, 401);
  }
  if (message.includes("perfil") || message.includes("administrador")) {
    return apiV1Error("FORBIDDEN", message, 403);
  }
  return apiV1Error("FINANCE_FAILED", message, 400);
}

/** Lista pacotes/sessões de um paciente (`?patientId=`). */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_READ_RATE_LIMIT, "api/v1/finances/purchases");
  if (!auth.ok) return auth.response;

  const patientId = request.nextUrl.searchParams.get("patientId")?.trim();
  if (!patientId) {
    return apiV1Error("INVALID_QUERY", "Informe patientId.", 400);
  }

  const listed = await listPatientPurchases(patientId);
  if (!listed.success || !listed.data) {
    return financeError(listed.success ? "Pacotes indisponíveis." : listed.error);
  }

  return apiV1Ok({
    purchases: listed.data.map((row) => ({
      purchase: {
        ...row.purchase,
        purchasedAt: row.purchase.purchasedAt.toISOString(),
        periodStart: row.purchase.periodStart?.toISOString() ?? null,
        periodEnd: row.purchase.periodEnd?.toISOString() ?? null,
      },
      pendingCount: row.pendingCount,
      consumedCount: row.consumedCount,
      hasIncomePayment: row.hasIncomePayment,
      sessions: row.sessions.map((s) => ({
        ...s,
        consumedAt: s.consumedAt?.toISOString() ?? null,
      })),
    })),
  });
}

/** Confirma uma venda sugerida pelo agente. Não grava sem este passo. */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_WRITE_RATE_LIMIT, "api/v1/finances/purchases");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error("INVALID_INPUT", parsed.error.issues.map((issue) => issue.message).join(" "), 400);
  }

  const created = await createPatientPurchase({
    ...parsed.data,
    paymentOccurredAt: new Date().toISOString(),
  });
  if (!created.success || !created.data) {
    return apiV1Error("PURCHASE_FAILED", created.success ? "Não foi possível registrar a venda." : created.error, 400);
  }
  return apiV1Ok(created.data);
}
