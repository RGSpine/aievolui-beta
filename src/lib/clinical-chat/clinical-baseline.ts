/**
 * BASELINE CLÍNICO — o "top tier" real que o comparativo de relato usa.
 *
 * O motor (`assess-patient-report.ts`) é puro: ele compara o relato do paciente
 * com um `expected` que alguém precisa montar. Este módulo é quem monta.
 *
 * FONTE (na ordem de autoridade do produto):
 *  1. `ClinicalSummary` de consulta gravada / evolução — fala do profissional;
 *  2. `ClinicalSummary` de laudo — vale como "o que o exame mostrou";
 *  3. `HealthTask` pendente — plano combinado (ex.: "tomar remédio X").
 *
 * O QUE NÃO ENTRA
 * Relato do próprio paciente. Comparar relato com relato não detecta novidade —
 * é justamente o que o produto quer pegar ("o que aparece que não existia na
 * consulta"). Por isso `HealthJournalEntry` fica de fora da baseline.
 *
 * MODULAÇÃO PELA DIARIZAÇÃO
 * O peso da consulta cai quando `structured.speakerMap.confidence === "low"`
 * (ver `consultationWeight`). Consulta antiga sem `speakerMap` vale cheio.
 */
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { parseStoredConsultationStructured } from "@/lib/b2c/consultation-structured";
import { SOURCE_WEIGHTS, consultationWeight } from "@/lib/clinical-chat/source-weights";

export type ClinicalBaseline = {
  /** Trecho do top tier que descreve o esperado (vai para o prompt). */
  text: string;
  /** De onde veio, para a resposta citar a origem certa. */
  kind: "professional_record" | "consultation";
  /** Peso já modulado pela diarização. */
  weight: number;
  /** Data ISO (yyyy-mm-dd) — a resposta cita a data, não "recentemente". */
  date: string | null;
  /** O top tier diz que a evolução esperada é de melhora? */
  expectsImprovement: boolean;
  /** Quantas fontes foram usadas para montar o trecho. */
  sources: number;
};

/**
 * Marcadores de "espero que melhore" no texto do profissional. Deliberadamente
 * conservador: só promoção explícita de recuperação. Sem isto, qualquer plano
 * vira "esperava melhora" e toda piora vira divergência HIGH — o detector
 * começaria a alarmar em dor crônica estável, que é o normal dela.
 */
const IMPROVEMENT_EXPECTATION =
  /\b(?:evolu(?:ção|ir|indo)[^.]{0,40}(?:melhor|favor[áa]vel|progress)|expectativa\s+de\s+melhora|deve\s+(?:melhorar|ceder|regredir)|tende\s+a\s+melhorar|quadro\s+em\s+melhora|boa\s+evolu[çc][ãa]o|recupera[çc][ãa]o\s+(?:esperada|progressiva)|retorno\s+gradual)/i;

function formatDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function clip(value: string, max: number): string {
  const clean = sanitizeText(value).replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  // Corta na fronteira de frase quando possível — trecho cortado no meio da
  // palavra muda o sentido da orientação citada no prompt.
  const cut = clean.slice(0, max);
  const lastStop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; "));
  return `${lastStop > max * 0.5 ? cut.slice(0, lastStop + 1) : cut}…`;
}

/**
 * Monta a baseline a partir do que existe no perfil.
 *
 * `windowDays` limita a janela: evolução de 8 meses atrás não é o "esperado
 * hoje". Padrão de 120 dias cobre pós-op e tratamento agudo sem trazer crônico
 * antigo para a comparação.
 *
 * Retorna `null` quando não há registro do profissional — e `null` significa
 * "não compare", nunca "está tudo bem".
 */
export async function loadClinicalBaseline(params: {
  healthProfileId: string;
  windowDays?: number;
  now?: Date;
}): Promise<ClinicalBaseline | null> {
  const now = params.now ?? new Date();
  const windowDays = params.windowDays ?? 120;
  const since = new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000);

  const summaries = await prisma.clinicalSummary.findMany({
    where: { healthProfileId: params.healthProfileId, createdAt: { gte: since } },
    orderBy: { createdAt: "desc" },
    take: 3,
    select: {
      translatedExplanation: true,
      originalText: true,
      sourceType: true,
      createdAt: true,
      structured: true,
    },
  });

  // Consulta gravada e evolução são o top tier; laudo entra depois.
  const consultations = summaries.filter(
    (item) =>
      item.sourceType !== "exam_ocr" && item.sourceType !== "exam_summary",
  );
  const chosen = (consultations.length > 0 ? consultations : summaries).slice(0, 2);

  const parts: string[] = [];
  let weight = 0;
  let kind: ClinicalBaseline["kind"] = "professional_record";
  let expectsImprovement = false;

  for (const item of chosen) {
    const structured = parseStoredConsultationStructured(item.structured);
    const source = item.sourceType ?? "manual";
    const isConsultation = source === "consultation_bundle" || source === "consultation";
    const itemWeight = isConsultation
      ? consultationWeight(structured.speakerMap?.confidence)
      : SOURCE_WEIGHTS.professionalRecord;

    if (itemWeight > weight) {
      weight = itemWeight;
      kind = isConsultation ? "consultation" : "professional_record";
    }

    const pieces = [
      item.translatedExplanation ? clip(item.translatedExplanation, 500) : "",
      structured.orientations.length > 0
        ? `Orientações: ${structured.orientations.slice(0, 4).map((o) => clip(o, 160)).join("; ")}`
        : "",
      structured.recommendations.length > 0
        ? `Recomendações: ${structured.recommendations.slice(0, 4).map((r) => clip(r, 160)).join("; ")}`
        : "",
      structured.attentionPoints.length > 0
        ? `Pontos de atenção: ${structured.attentionPoints.slice(0, 3).map((a) => clip(a, 160)).join("; ")}`
        : "",
    ].filter(Boolean);

    if (pieces.length === 0) continue;

    const joined = pieces.join(" | ");
    parts.push(`[${formatDate(item.createdAt)}${isConsultation ? " · consulta gravada" : ""}] ${joined}`);
    if (IMPROVEMENT_EXPECTATION.test(joined)) expectsImprovement = true;
  }

  // Plano combinado como tarefa pendente também é "o que se esperava".
  const pendingTasks = await prisma.healthTask.findMany({
    where: {
      healthProfileId: params.healthProfileId,
      isCompleted: false,
      scheduledTime: { gte: since },
    },
    orderBy: { scheduledTime: "asc" },
    take: 4,
    select: { title: true, type: true, scheduledTime: true },
  });
  for (const task of pendingTasks) {
    const when = task.scheduledTime ? formatDate(task.scheduledTime) : "sem data";
    parts.push(`[tarefa ${task.type} · ${when}] ${clip(task.title, 160)}`);
  }

  if (parts.length === 0) return null;

  const latestDate = chosen[0]?.createdAt ?? null;
  return {
    text: parts.join("\n").slice(0, 2_000),
    kind,
    weight: weight > 0 ? weight : SOURCE_WEIGHTS.professionalRecord,
    date: latestDate ? formatDate(latestDate) : null,
    expectsImprovement,
    sources: chosen.length + pendingTasks.length,
  };
}
