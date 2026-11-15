import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import {
  listRecurringExpenses,
  setRecurringExpenseActive,
  upsertRecurringExpense,
} from "@/app/actions/clinic-finances";
import { OFFICE_FINANCE_PLAN_ERROR } from "@/lib/office-finance-access";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

const Schema = z.object({
  name: z.string().trim().min(1).max(200),
  amountCents: z.number().int().positive(),
  category: z.string().max(120).optional(),
  method: z.enum(["PIX", "CASH", "CARD", "TRANSFER", "OTHER"]).optional(),
  frequency: z.enum(["WEEKLY", "MONTHLY", "YEARLY"]).optional(),
  anchorDay: z.number().int().min(1).max(31).optional(),
});

const ActiveSchema = z.object({
  id: z.string().min(1),
  active: z.boolean(),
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

/** Lista despesas fixas (ADMIN). */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_READ_RATE_LIMIT, "api/v1/finances/recurring");
  if (!auth.ok) return auth.response;

  const listed = await listRecurringExpenses();
  if (!listed.success || !listed.data) {
    return financeError(listed.success ? "Despesas fixas indisponíveis." : listed.error);
  }

  return apiV1Ok({ expenses: listed.data });
}

/** Ativa/desativa despesa fixa (`?action=active`). */
export async function PATCH(request: NextRequest) {
  const auth = await requireApiV1Auth(
    request,
    API_V1_WRITE_RATE_LIMIT,
    "api/v1/finances/recurring/patch",
  );
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }
  const parsed = ActiveSchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error(
      "INVALID_INPUT",
      parsed.error.issues.map((issue) => issue.message).join(" "),
      400,
    );
  }

  const updated = await setRecurringExpenseActive(parsed.data);
  if (!updated.success) {
    return financeError(updated.error);
  }
  return apiV1Ok({ id: parsed.data.id, active: parsed.data.active });
}

/** Confirma um gasto fixo sugerido pelo agente. */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_WRITE_RATE_LIMIT, "api/v1/finances/recurring");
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

  const saved = await upsertRecurringExpense(parsed.data);
  if (!saved.success || !saved.data) {
    return apiV1Error("RECURRING_FAILED", saved.success ? "Não foi possível salvar o gasto fixo." : saved.error, 400);
  }
  return apiV1Ok(saved.data);
}
