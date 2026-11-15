import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import {
  getFinanceAccess,
  listProfessionalServices,
  upsertProfessionalService,
} from "@/app/actions/clinic-finances";
import { OFFICE_FINANCE_PLAN_ERROR } from "@/lib/office-finance-access";
import { API_V1_READ_RATE_LIMIT, API_V1_WRITE_RATE_LIMIT } from "@/lib/rate-limit";

const UpsertSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(4000).optional(),
  defaultPriceCents: z.number().int().min(0).max(100_000_000),
  active: z.boolean().optional(),
  billingMode: z.enum(["SESSION", "MONTHLY"]).optional(),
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

/** Lista o catálogo. MEMBER vê; ADMIN edita via POST. */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_READ_RATE_LIMIT, "api/v1/finances/services");
  if (!auth.ok) return auth.response;

  const access = await getFinanceAccess();
  if (!access.success || !access.data) {
    return financeError(access.success ? "Acesso financeiro indisponível." : access.error);
  }

  const listed = await listProfessionalServices();
  if (!listed.success || !listed.data) {
    return financeError(listed.success ? "Catálogo indisponível." : listed.error);
  }

  return apiV1Ok({
    access: access.data,
    services: listed.data,
  });
}

/** Cria ou atualiza serviço (ADMIN). */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_WRITE_RATE_LIMIT, "api/v1/finances/services");
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }
  const parsed = UpsertSchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error("INVALID_INPUT", parsed.error.issues.map((issue) => issue.message).join(" "), 400);
  }

  const saved = await upsertProfessionalService(parsed.data);
  if (!saved.success || !saved.data) {
    return financeError(saved.success ? "Não foi possível salvar o serviço." : saved.error);
  }
  return apiV1Ok(saved.data);
}
