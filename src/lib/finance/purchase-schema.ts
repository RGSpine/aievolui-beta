import { z } from "zod";

/**
 * Schema de criação de venda/pacote (Consultório Financeiro).
 * Inclui gates P2 em `superRefine` (consumeFirstSessionAt exige vínculo).
 */
export const createPurchaseSchema = z
  .object({
    patientId: z.string().min(1),
    professionalServiceId: z.string().min(1),
    type: z.enum(["SINGLE", "PACKAGE"]),
    agreedPriceCents: z.coerce.number().int().min(0).max(500_000_000),
    sessionCountTotal: z.coerce.number().int().optional(),
    notes: z.string().max(4000).optional(),
    registerIncomePayment: z.boolean().optional(),
    paymentMethod: z.enum(["PIX", "CASH", "CARD", "TRANSFER", "OTHER"]).optional(),
    paymentOccurredAt: z.coerce.date().optional(),
    paymentDescription: z.string().max(500).optional(),
    idempotencyKey: z.string().trim().min(8).max(200).optional(),
    originAppointmentId: z.string().trim().min(1).optional(),
    /**
     * Quando a evolução afirma que esta consulta é sessão do plano,
     * baixa a 1ª sessão pendente na data do atendimento.
     */
    consumeFirstSessionAt: z.coerce.date().optional(),
    /** Liga o consumo à evolução (idempotente via SessionConsumptionEvent.evolutionId). */
    evolutionId: z.string().trim().min(1).optional(),
    serviceSpaceId: z.string().trim().min(1).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "SINGLE" && data.sessionCountTotal !== undefined && data.sessionCountTotal !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Consulta única usa 1 sessão.",
      });
    }
    if (
      data.type === "PACKAGE" &&
      (!data.sessionCountTotal || data.sessionCountTotal < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Pacote precisa de ao menos 2 sessões.",
      });
    }
    if (data.registerIncomePayment === true && data.agreedPriceCents < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe um valor maior que zero para registrar o pagamento no caixa.",
        path: ["agreedPriceCents"],
      });
    }
    if (
      data.consumeFirstSessionAt &&
      data.consumeFirstSessionAt.getTime() > Date.now() + 24 * 60 * 60 * 1000
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "A data da sessão realizada não pode estar no futuro.",
        path: ["consumeFirstSessionAt"],
      });
    }
    // Baixa de 1ª sessão exige vínculo explícito (evolução ou marcação) — evita P2 bypass.
    if (data.consumeFirstSessionAt && !data.evolutionId && !data.originAppointmentId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Para baixar a 1ª sessão, informe a evolução (evolutionId) ou a marcação de origem.",
        path: ["consumeFirstSessionAt"],
      });
    }
  });

export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;

/** Mensagens estáveis das guardas P2 (espelham purchase-guards / clinic-finances). */
export const P2_GATE_MESSAGES = {
  evolutionAgendaOwned:
    "Esta evolução veio da Agenda. O serviço, a receita e a baixa de sessão são tratados pela marcação vinculada — não é permitido criar outra venda aqui.",
  dayAgendaOwned:
    "Há evolução de hoje vinculada à Agenda. O serviço e a receita ficam com a marcação — não crie venda paralela.",
  appointmentHasPurchase: "Já existe uma venda vinculada a esta marcação. Não crie outra.",
  appointmentHasIncome:
    "Esta marcação já tem entrada no caixa. Não registre outra venda para o mesmo atendimento.",
  appointmentHasSession:
    "Esta marcação já está vinculada a uma sessão de pacote. Não crie outra venda aqui.",
  consumeRequiresLink:
    "Para baixar a 1ª sessão, informe a evolução (evolutionId) ou a marcação de origem.",
} as const;

/**
 * Predicado puro: evolução com appointmentId não pode abrir venda standalone.
 */
export function evolutionBlocksStandalonePurchase(evo: {
  appointmentId: string | null;
} | null): boolean {
  return Boolean(evo?.appointmentId);
}

/**
 * Predicado puro: marcação já “dona” do financeiro bloqueia nova venda
 * (exceto replay idempotente — tratado pelo caller).
 */
export function originAppointmentBlocksNewPurchase(appt: {
  patientServiceSessionId: string | null;
  originatedPurchase: { id: string; idempotencyKey: string | null } | null;
  financialTransaction: { id: string; kind: string; voidedAt?: Date | null } | null;
} | null, idempotencyKey?: string): { blocked: boolean; reason?: string } {
  if (!appt) {
    return { blocked: true, reason: "A marcação de origem não pertence ao paciente selecionado." };
  }
  const existing = appt.originatedPurchase;
  if (existing) {
    if (
      idempotencyKey &&
      existing.idempotencyKey &&
      existing.idempotencyKey === idempotencyKey
    ) {
      return { blocked: false };
    }
    return { blocked: true, reason: P2_GATE_MESSAGES.appointmentHasPurchase };
  }
  const activeIncome =
    appt.financialTransaction &&
    appt.financialTransaction.kind === "INCOME" &&
    !appt.financialTransaction.voidedAt;
  if (activeIncome) {
    return { blocked: true, reason: P2_GATE_MESSAGES.appointmentHasIncome };
  }
  if (appt.patientServiceSessionId) {
    return { blocked: true, reason: P2_GATE_MESSAGES.appointmentHasSession };
  }
  return { blocked: false };
}
