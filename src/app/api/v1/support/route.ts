import type { NextRequest } from "next/server";
import { apiV1Error, apiV1Ok, requireApiV1Auth } from "@/lib/api-v1/response";
import {
  sendFeedbackSchema,
  sendSupportFeedback,
} from "@/lib/support/send-feedback";
import {
  buildProSupportWhatsAppUrl,
  PRO_PRIORITY_SUPPORT_SLA_LABEL,
} from "@/lib/pro-priority-support";
import { canUsePrioritySupport } from "@/lib/plan-limits";
import { API_V1_READ_RATE_LIMIT, enforceRateLimit } from "@/lib/rate-limit";

/** Metadados de suporte (WhatsApp PRO + categorias). */
export async function GET(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_READ_RATE_LIMIT, "api/v1/support");
  if (!auth.ok) return auth.response;

  const priority = canUsePrioritySupport(
    auth.ctx.dbUser.plan,
    auth.ctx.email,
    auth.ctx.dbUser.isInfluencer,
  );

  return apiV1Ok({
    prioritySupport: priority,
    prioritySlaLabel: PRO_PRIORITY_SUPPORT_SLA_LABEL,
    whatsappUrl: priority
      ? buildProSupportWhatsAppUrl({
          userName: auth.ctx.dbUser.name,
          userEmail: auth.ctx.email,
        })
      : null,
    categories: [
      { value: "feedback", label: "Feedback geral" },
      { value: "bug", label: "Reportar problema" },
      { value: "duvida", label: "Dúvida" },
      { value: "reclamacao", label: "Reclamação" },
      { value: "sugestao", label: "Sugestão" },
    ],
  });
}

/** Envia mensagem de suporte/feedback por e-mail (SAC). */
export async function POST(request: NextRequest) {
  const auth = await requireApiV1Auth(request, API_V1_READ_RATE_LIMIT, "api/v1/support/send");
  if (!auth.ok) return auth.response;

  const email = auth.ctx.email;
  if (!email) {
    return apiV1Error("UNAUTHORIZED", "Faça login para enviar sua mensagem.", 401);
  }

  const rl = await enforceRateLimit(`support:${email.toLowerCase()}`, {
    maxRequests: 5,
    windowSeconds: 3600,
  });
  if (!rl.allowed) {
    return apiV1Error(
      "RATE_LIMITED",
      `Você já enviou muitas mensagens. Tente novamente em ${rl.resetIn} segundos.`,
      429,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiV1Error("INVALID_JSON", "Corpo JSON inválido.", 400);
  }
  const parsed = sendFeedbackSchema.safeParse(body);
  if (!parsed.success) {
    return apiV1Error(
      "INVALID_INPUT",
      parsed.error.issues.map((issue) => issue.message).join(" "),
      400,
    );
  }

  try {
    const sent = await sendSupportFeedback({
      authUserId: auth.ctx.authUserId,
      email,
      userId: auth.ctx.dbUser.id,
      userName: auth.ctx.dbUser.name,
      userPlan: auth.ctx.dbUser.plan,
      userProfession: auth.ctx.dbUser.profession,
      category: parsed.data.category,
      subject: parsed.data.subject,
      message: parsed.data.message,
      origin: "mobile",
    });
    if (!sent.ok) {
      return apiV1Error("SUPPORT_FAILED", sent.error, 503);
    }
    return apiV1Ok({ sent: true as const });
  } catch {
    return apiV1Error("SUPPORT_FAILED", "Erro ao enviar mensagem. Tente novamente.", 500);
  }
}
