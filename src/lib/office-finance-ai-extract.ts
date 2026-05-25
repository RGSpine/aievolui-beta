import type { Part } from "@google/generative-ai";
import { z } from "zod";
import { generateContentSafeWithModelFallback } from "@/lib/gemini";
import { formatAiProviderErrorForUser } from "@/lib/ai-provider-user-message";
import { sanitizeText } from "@/lib/sanitize";

/** Saída esperada do modelo (JSON). */
export const officeFinanceModelOutputSchema = z.object({
  recordType: z.enum(["patient_sale", "standalone_transaction", "unclear"]),
  patientNameGuess: z.string().max(200).nullable().optional(),
  professionalServiceGuess: z.string().max(200).nullable().optional(),
  purchaseTypeGuess: z.enum(["SINGLE", "PACKAGE"]).nullable().optional(),
  packageSessionsGuess: z.number().int().min(2).max(200).nullable().optional(),
  /** Valor em reais (ex.: 350.5) ou null se incerto. */
  agreedAmountReais: z.number().nonnegative().nullable().optional(),
  transactionKindGuess: z.enum(["INCOME", "EXPENSE"]).nullable().optional(),
  paymentMethodGuess: z
    .enum(["CASH", "PIX", "CARD", "TRANSFER", "OTHER"])
    .nullable()
    .optional(),
  occurredDateGuess: z.string().max(64).nullable().optional(),
  registerSalePaymentGuess: z.boolean().nullable().optional(),
  narrativeSummaryPt: z.string().max(800).nullable().optional(),
  confidenceOverall: z.number().min(0).max(1),
});

export type OfficeFinanceModelOutput = z.infer<typeof officeFinanceModelOutputSchema>;

export type OfficeFinanceContextPatient = { id: string; name: string };
export type OfficeFinanceContextService = {
  id: string;
  name: string;
  defaultPriceCents: number;
};

function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function parseModelJson(text: string): unknown {
  try {
    return JSON.parse(stripJsonFences(text));
  } catch {
    return null;
  }
}

function normalizeForMatch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function resolvePatientIdFromGuess(
  guess: string | null | undefined,
  patients: OfficeFinanceContextPatient[],
): { id: string; name: string } | null {
  if (!guess || patients.length === 0) return null;
  const g = normalizeForMatch(guess);
  if (!g) return null;
  for (const p of patients) {
    const n = normalizeForMatch(p.name);
    if (n === g || n.includes(g) || g.includes(n)) {
      return { id: p.id, name: p.name };
    }
  }
  const gTokens = g.split(" ").filter((t) => t.length > 2);
  let best: { id: string; name: string; score: number } | null = null;
  for (const p of patients) {
    const n = normalizeForMatch(p.name);
    let score = 0;
    for (const t of gTokens) {
      if (n.includes(t)) score += t.length;
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { id: p.id, name: p.name, score };
    }
  }
  return best ? { id: best.id, name: best.name } : null;
}

export function resolveServiceIdFromGuess(
  guess: string | null | undefined,
  services: OfficeFinanceContextService[],
): { id: string; name: string } | null {
  if (!guess || services.length === 0) return null;
  const g = normalizeForMatch(guess);
  if (!g) return null;
  for (const s of services) {
    const n = normalizeForMatch(s.name);
    if (n === g || n.includes(g) || g.includes(n)) {
      return { id: s.id, name: s.name };
    }
  }
  return null;
}

/** Converte entrada livre pt-BR / ISO para `yyyy-mm-dd` no fuso local de interpretação simples. */
export function coerceDateGuessToYyyyMmDd(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (br) {
    const dd = br[1]!.padStart(2, "0");
    const mm = br[2]!.padStart(2, "0");
    const yy = br[3]!;
    return `${yy}-${mm}-${dd}`;
  }
  return null;
}

function reaisToCents(amount: number | null | undefined): number | null {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return null;
  return Math.round(amount * 100);
}

export type OfficeFinanceExtractionEnvelope = {
  model: OfficeFinanceModelOutput;
  resolvedPatientId: string | null;
  resolvedProfessionalServiceId: string | null;
  suggestedAgreedPriceCents: number | null;
  suggestedStandaloneAmountCents: number | null;
  suggestedOccurredYyyyMmDd: string | null;
  warnings: string[];
};

export function envelopeFromModelOutput(
  parsed: OfficeFinanceModelOutput,
  patients: OfficeFinanceContextPatient[],
  services: OfficeFinanceContextService[],
): OfficeFinanceExtractionEnvelope {
  const warnings: string[] = [];

  const patientMatch = resolvePatientIdFromGuess(parsed.patientNameGuess ?? null, patients);
  if (
    parsed.recordType === "patient_sale" &&
    (parsed.patientNameGuess?.trim()?.length ?? 0) > 0 &&
    !patientMatch
  ) {
    warnings.push("Paciente mencionado não foi relacionado à sua lista; escolha manualmente.");
  }

  let resolvedServiceId: string | null = null;
  if (parsed.recordType === "patient_sale") {
    const svc = resolveServiceIdFromGuess(parsed.professionalServiceGuess ?? null, services);
    resolvedServiceId = svc?.id ?? null;
    if (
      (parsed.professionalServiceGuess?.trim()?.length ?? 0) > 0 &&
      parsed.recordType === "patient_sale" &&
      !resolvedServiceId
    ) {
      warnings.push("Serviço mencionado não casou com o catálogo; escolha manualmente ou cadastre o serviço.");
    }
  }

  const cents = reaisToCents(parsed.agreedAmountReais ?? null);

  let suggestedOccurred = coerceDateGuessToYyyyMmDd(parsed.occurredDateGuess ?? null);
  if (!suggestedOccurred && parsed.recordType !== "unclear") {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const da = String(d.getDate()).padStart(2, "0");
    suggestedOccurred = `${y}-${m}-${da}`;
    if (parsed.occurredDateGuess?.trim()) {
      warnings.push("Data reconhecida de forma ambígua — verifique na forma.");
    }
  }

  if (parsed.confidenceOverall < 0.45) {
    warnings.push("Confiança da extração foi baixa; confira todos os campos antes de guardar.");
  }

  const summary = parsed.narrativeSummaryPt?.trim()
    ? sanitizeText(parsed.narrativeSummaryPt)
    : null;

  return {
    model: summary ? { ...parsed, narrativeSummaryPt: summary } : parsed,
    resolvedPatientId: patientMatch?.id ?? null,
    resolvedProfessionalServiceId: resolvedServiceId,
    suggestedAgreedPriceCents:
      parsed.recordType === "patient_sale" ? cents : null,
    suggestedStandaloneAmountCents:
      parsed.recordType === "standalone_transaction" ? cents : null,
    suggestedOccurredYyyyMmDd: suggestedOccurred,
    warnings,
  };
}

export type OfficeFinanceExtractInputFile = {
  base64: string;
  mimeType: string;
  fileName?: string;
};

/**
 * Gemini multimodal: áudio falado pelo profissional e/ou imagens/PDF de comprovantes.
 */
export async function runOfficeFinanceExtraction(params: {
  audio?: { mimeType: string; base64: string } | null;
  images: OfficeFinanceExtractInputFile[];
  patients: OfficeFinanceContextPatient[];
  services: OfficeFinanceContextService[];
}): Promise<{ ok: true; envelope: OfficeFinanceExtractionEnvelope } | { ok: false; error: string }> {
  const { audio, images, patients, services } = params;

  const patientLines = patients
    .map((p) => `- id="${p.id}" | nome="${p.name.replace(/"/g, '\\"')}"`)
    .join("\n");
  const serviceLines = services
    .map(
      (s) =>
        `- id="${s.id}" | nome="${s.name.replace(/"/g, '\\"')}" | referência ~ R$ ${(s.defaultPriceCents / 100).toFixed(2)}`,
    )
    .join("\n");

  const promptText = `
És um assistente para registos financeiros de um consultório de saúde no Brasil.

TAREFA: analisa o ÁUDIO e/ou os FICHEIROS de imagem/PDF enviados (comprovante, recibo, nota escrita).

CONTEXTOS já conhecidos do profissional (usa só para desambiguar nomes; NÃO inventes ids):
Pacientes cadastrados:
${patients.length ? patientLines : "(vazio)"}

Serviços no catálogo:
${services.length ? serviceLines : "(vazio)"}

REGRAS:
- Responde apenas com UM objecto JSON válido (sem texto fora do JSON, sem Markdown).
- Não cries dados clínicos de pacientes; só financeiro/recibo/caixa.
- recordType:
  • "patient_sale" — quando o profissional fala/comprou serviço (consulta única ou pacote) PARA UM paciente.
  • "standalone_transaction" — receita ou despesa geral sem venda específica a paciente/catálogo (ex.: aluguel, materiais).
  • "unclear" — quando não há informação suficiente.
- agreedAmountReais: número decimal em reais brasileiros (ex.: 150 para R$150); null se não for dedutível com segurança.
- occurredDateGuess: data em dd/mm/aaaa ou yyyy-mm-dd se existir na mídia; senão null.
- purchaseTypeGuess e packageSessionsGuess: só quando for pacote (≥2 sessões); senão SINGLE ou null conforme evidência.
- paymentMethodGuess: melhor inferência (PIX, dinheiro, cartão…) ou null.
- registerSalePaymentGuess: true se ficar implícito que o pagamento JÁ foi recebido e deve aparecer como entrada no caixa; false caso contrário; null se incerto.

Schema EXACTO das chaves JSON (todas obrigatórias):
recordType | patientNameGuess | professionalServiceGuess | purchaseTypeGuess | packageSessionsGuess |
agreedAmountReais | transactionKindGuess | paymentMethodGuess | occurredDateGuess |
registerSalePaymentGuess | narrativeSummaryPt | confidenceOverall

Se não encontrares dados para um campo texto/número, usa null onde permitido pela descrição.
`.trim();

  const parts: Part[] = [{ text: promptText }];

  if (audio?.base64) {
    parts.push({
      inlineData: { mimeType: audio.mimeType || "audio/webm", data: audio.base64 },
    });
    parts.push({ text: "(áudio acima — transcreve conceitos financeiros apenas)" });
  }

  if (images.length > 0) {
    parts.push({ text: "Anexos (imagens/comprovantes) seguem para OCR:" });
    for (const img of images) {
      parts.push({
        inlineData: { mimeType: img.mimeType, data: img.base64 },
      });
    }
  }

  try {
    const sys = `
És especializado em OCR e áudio curtos sobre finanças de consultório médico/paramédico brasileiro.
Nunca inventas pacientes nem valores; quando incerto, null e confidenceOverall baixo.
Respondes só JSON strict.
`.trim();

    const { result } = await generateContentSafeWithModelFallback(
      {
        systemInstruction: sys,
        generationConfig: {
          temperature: 0.15,
          responseMimeType: "application/json",
        },
      },
      parts,
      120_000,
    );

    const text = result.response.text();
    if (!text?.trim()) {
      return { ok: false, error: "Modelo não devolveu conteúdo." };
    }
    const json = parseModelJson(text);
    const parsedOuter = officeFinanceModelOutputSchema.safeParse(json);
    if (!parsedOuter.success) {
      return { ok: false, error: "Resposta da IA não pôde ser validada." };
    }
    const envelope = envelopeFromModelOutput(parsedOuter.data, patients, services);
    return { ok: true, envelope };
  } catch (e) {
    return { ok: false, error: formatAiProviderErrorForUser(e) };
  }
}
