import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { getPatientAccessScope } from "@/lib/intra-user/patient-access";
import {
  scopedPatientWhereOrEmpty,
  type ActiveIntraUser,
} from "@/lib/intra-user/patient-scope";
import { parseClinicalCaseHighlightsStored } from "@/lib/clinical-case-highlights";
import { formatEvidenceBlockForPrompt } from "@/lib/clinical-chat/citations";
import type { ClinicalChatCitation } from "@/lib/clinical-chat/citations";
import type { OnDemandExamAnalysisBlock } from "@/lib/clinical-chat/analyze-requested-exam";
import {
  ESTER_AGENT_NAME,
  ESTER_SYSTEM_IDENTITY,
} from "@/lib/clinical-chat/ester-branding";
import {
  CHAT_HISTORY_MESSAGES,
  CHAT_MAX_CHARS_PER_EXAM,
  CHAT_MAX_CHARS_PER_ROW,
  CHAT_MAX_EVOLUTION_ROWS,
  CHAT_MAX_EXAM_ROWS,
  CHAT_MAX_METRIC_ROWS,
  CHAT_TOTAL_BUDGET,
} from "@/lib/clinical-chat/constants";
import {
  CLINICAL_TIERS_RESERVED_SHARE,
  CONTEXT_TIER_BUDGET,
  CONTEXT_TIER_FLOOR,
  CONTEXT_TIER_LABEL,
  CONTEXT_TIER_RANK,
  buildInformationHierarchyRules,
  tierHeader,
  type ContextTier,
} from "@/lib/clinical-chat/context-hierarchy";
import {
  coerceMedicationsAndSupplementsForReview,
  formatMedicationsAndSupplementsForDocument,
  medicationsAndSupplementsHasContent,
} from "@/lib/evolution-artifacts";
import type {
  ConsultationStructured,
} from "@/lib/b2c/consultation-structured";
import { formatDailyHealthTierBlock } from "@/lib/b2c/daily-health-metrics";
import { formatJournalDomainTierBlock } from "@/lib/b2c/journal-domains";
import {
  journalBodyForDisplay,
  resolveJournalDomains,
} from "@/lib/b2c/journal-structured";
import { journalSourceLabel } from "@/lib/b2c/health-journal-display";
import { toDailyHealthCheckView } from "@/lib/b2c/daily-health-display";

export {
  CHAT_HISTORY_MESSAGES,
  CHAT_MAX_EVOLUTION_ROWS,
  CHAT_MAX_CHARS_PER_ROW,
  CHAT_TOTAL_BUDGET,
} from "@/lib/clinical-chat/constants";

export type PatientChatContext = {
  patientId: string;
  name: string;
  age: string | null;
  diagnosis: string | null;
  clinicalSummary: string | null;
  highlightsBullets: string[];
  evolutionCount: number;
  examCount: number;
  evolutionBlock: string;
  examsBlock: string;
  medicationsBlock: string;
  metricsBlock: string;
  /** T4 — consultas gravadas pelo paciente (ClinicalSummary do mapa). */
  consultationBlock: string;
  /** T5 — relatos do próprio paciente. */
  journalBlock: string;
  /** T6 — check-in diário + wearables (métricas aritméticas + linhas cruas). */
  dailyHealthBlock: string;
  /** Diagnóstico de degradação: tiers cortados por orçamento. */
  degradedTiers: ContextTier[];
  /** Há consulta gravada (T4) — usado nas regras de hierarquia. */
  hasConsultationRecordings: boolean;
  hasDailyCheckins: boolean;
  /**
   * T3.5 — bloco de busca no histórico longo. Opcional: só existe quando a
   * pergunta pedia algo fora da janela recente (`attachHistoryRetrieval`).
   */
  retrievalBlock?: string | null;
  hasRetrieval?: boolean;
};

export type ChatHistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

function dateLabel(value: Date): string {
  return value.toLocaleDateString("pt-BR");
}

/**
 * Orçamento com tier: a implementação vive em `tier-budget.ts` (módulo puro,
 * testável sem Prisma). Reexportado aqui para os chamadores existentes e
 * importado para uso interno neste arquivo.
 */
export { TierBudget } from "@/lib/clinical-chat/tier-budget";
import { TierBudget } from "@/lib/clinical-chat/tier-budget";

/** Mapa do paciente ligado à ficha: via reserva, e-mail ou vínculo (read-only). */
async function resolveLinkedHealthProfileId(params: {
  tenantUserId: string;
  chartPatientId: string;
  chartEmail: string | null;
}): Promise<string | null> {
  const profile = await prisma.professionalProfile.findUnique({
    where: { userId: params.tenantUserId },
    select: { id: true },
  });

  if (profile) {
    // Escolha explícita do paciente (HealthShareGrant) tem precedência.
    if (params.chartEmail) {
      const booked = await prisma.scheduleSlot.findMany({
        where: {
          status: "BOOKED",
          patientId: { not: null },
          professionalProfileId: profile.id,
          OR: [
            { appointment: { patientId: params.chartPatientId } },
            {
              patient: {
                authUserId: { not: null },
                email: { equals: params.chartEmail, mode: "insensitive" },
              },
            },
          ],
        },
        select: { patientId: true },
        take: 20,
      });
      const b2cPatientIds = [
        ...new Set(
          booked.map((s) => s.patientId).filter((id): id is string => Boolean(id)),
        ),
      ];
      if (b2cPatientIds.length > 0) {
        const grant = await prisma.healthShareGrant.findFirst({
          where: {
            professionalProfileId: profile.id,
            healthProfile: { patientId: { in: b2cPatientIds } },
          },
          orderBy: { createdAt: "desc" },
          select: { healthProfileId: true },
        });
        if (grant) return grant.healthProfileId;
      }
    }

    const accepted = await prisma.professionalMapInvite.findFirst({
      where: {
        professionalUserId: params.tenantUserId,
        chartPatientId: params.chartPatientId,
        acceptedHealthProfileId: { not: null },
      },
      orderBy: { acceptedAt: "desc" },
      select: { acceptedHealthProfileId: true },
    });
    if (accepted?.acceptedHealthProfileId) return accepted.acceptedHealthProfileId;

    const link = await prisma.professionalPatientLink.findFirst({
      where: {
        professionalProfileId: profile.id,
        status: "ACTIVE",
        healthProfile: {
          patient: { email: { equals: params.chartEmail ?? "___", mode: "insensitive" } },
        },
      },
      select: { healthProfileId: true },
    });
    if (link) return link.healthProfileId;
  }

  const direct = await prisma.patient.findFirst({
    where: {
      userId: params.tenantUserId,
      authUserId: { not: null },
      ...(params.chartEmail
        ? { email: { equals: params.chartEmail, mode: "insensitive" as const } }
        : {}),
    },
    select: { healthProfiles: { take: 1, select: { id: true } } },
  });
  return direct?.healthProfiles[0]?.id ?? null;
}

function consultationTurnSummary(structured: ConsultationStructured): string[] {
  const lines: string[] = [];
  if (structured.professionalName) {
    lines.push(
      `Profissional: ${structured.professionalName}${
        structured.specialty ? ` (${structured.specialty})` : ""
      }`,
    );
  }
  const list = (label: string, items: string[]) =>
    items.length > 0 ? `${label}: ${items.join("; ")}` : null;
  const recs = list("Recomendações do profissional", structured.recommendations);
  const attn = list("Pontos de atenção", structured.attentionPoints);
  const orient = list("Orientações práticas", structured.orientations);
  for (const line of [recs, attn, orient]) if (line) lines.push(line);
  return lines;
}

export async function buildPatientContextForChat(
  patientId: string,
  userId: string,
  options?: { activeIntraUser?: ActiveIntraUser | null },
): Promise<PatientChatContext | null> {
  // Web (cookie): escopo da sessão. API v1 (Bearer): perfil já resolvido no header.
  // Sem perfil → fail-closed. Nunca promove a tenant-wide.
  const scope =
    options && "activeIntraUser" in options
      ? {
          tenantId: userId,
          activeIntraUser: options.activeIntraUser ?? null,
          denied: !options.activeIntraUser,
        }
      : await getPatientAccessScope();
  const scopeWhere = scopedPatientWhereOrEmpty(userId, scope);
  const patient = await prisma.patient.findFirst({
    where: { ...scopeWhere, id: patientId },
    select: {
      id: true,
      name: true,
      age: true,
      email: true,
      diagnosis: true,
      clinicalSummary: true,
      clinicalCaseHighlights: true,
      _count: { select: { evolutions: true, exams: true } },
    },
  });
  if (!patient) return null;

  const healthProfileId = await resolveLinkedHealthProfileId({
    tenantUserId: userId,
    chartPatientId: patientId,
    chartEmail: patient.email,
  });

  const [evRows, examRows, metricRows, consultationRows, journalRows, dailyRows] =
    await Promise.all([
      // T1 — prontuário assinado pelo profissional.
      prisma.evolution.findMany({
        where: { patientId, patient: { userId } },
        orderBy: { date: "desc" },
        take: CHAT_MAX_EVOLUTION_ROWS,
        select: { content: true, date: true, tags: true, medicationsAndSupplements: true },
      }),
      // T3 — pasta de exames.
      prisma.patientExam.findMany({
        where: { patientId, patient: { userId } },
        orderBy: { createdAt: "desc" },
        take: CHAT_MAX_EXAM_ROWS,
        select: {
          title: true,
          aiSummary: true,
          source: true,
          documentType: true,
          createdAt: true,
        },
      }),
      // T2 — métricas da Evolução Visual.
      prisma.patientMetric.findMany({
        where: { patientId, patient: { userId } },
        orderBy: { date: "desc" },
        take: CHAT_MAX_METRIC_ROWS,
        select: { name: true, value: true, unit: true, date: true, reasoning: true },
      }),
      // T4 — consultas gravadas do mapa do paciente.
      healthProfileId
        ? prisma.clinicalSummary.findMany({
            where: { healthProfileId },
            orderBy: { createdAt: "desc" },
            take: 10,
            select: {
              createdAt: true,
              sourceType: true,
              translatedExplanation: true,
              structured: true,
            },
          })
        : Promise.resolve([]),
      // T5 — relatos do próprio paciente.
      healthProfileId
        ? prisma.healthJournalEntry.findMany({
            where: { healthProfileId },
            orderBy: { createdAt: "desc" },
            take: 20,
    select: { createdAt: true, body: true, source: true },
          })
        : Promise.resolve([]),
      // T6 — check-in diário.
      healthProfileId
        ? prisma.dailyHealthCheck.findMany({
            where: { healthProfileId },
            orderBy: { day: "desc" },
            take: 14,
            select: {
              day: true,
              waterMl: true,
              sleepMinutes: true,
              sleepQuality: true,
              urineColor: true,
              bristolType: true,
              stoolColor: true,
              activityMinutes: true,
              wearableSource: true,
              wearableSteps: true,
              wearableSleepMinutes: true,
              wearableActiveMinutes: true,
              wearableSyncedAt: true,
              lifeStageCheck: true,
            },
          })
        : Promise.resolve([]),
    ]);

  const budget = new TierBudget();

  // ── T2 (ficha) primeiro: cabeçalho curto e de altíssima prioridade ──
  const highlights = parseClinicalCaseHighlightsStored(patient.clinicalCaseHighlights);
  const chartBlock = [
    patient.clinicalSummary?.trim()
      ? `Resumo clínico (IA):\n${patient.clinicalSummary.trim()}`
      : null,
    highlights?.bullets.length
      ? `Tópicos do caso:\n${highlights.bullets.map((b) => `• ${b}`).join("\n")}`
      : null,
  ]
    .filter(Boolean)
    .join("\n\n");

  const chartBudgetText =
    budget.take("T2_chart", `${tierHeader("T2_chart")}\n`, chartBlock || "(Sem resumo clínico gerado.)", 160) ??
    "";

  // ── T1 (evoluções) ──
  const evolutionChunks: string[] = [];
  for (const ev of evRows) {
    const rawEvo = (ev.content || "").trim();
    if (!rawEvo) continue;
    const cleaned = sanitizeText(rawEvo).slice(0, CHAT_MAX_CHARS_PER_ROW);
    if (!cleaned) continue;
    const tagStr =
      ev.tags && ev.tags.length > 0 ? ` Tags: ${ev.tags.slice(0, 8).join(", ")}.` : "";
    const piece = budget.take(
      "T1_evolution",
      `--- Evolução ${dateLabel(ev.date)}.${tagStr} ---\n`,
      cleaned,
      240,
    );
    if (piece) evolutionChunks.push(piece);
    if (budget.room("T1_evolution") < 240) break;
  }
  const evolutionBlock =
    evolutionChunks.join("\n\n") ||
    "(Sem texto registrado nas evoluções.)";

  // ── T3 (exames) ──
  const examChunks: string[] = [];
  for (const exam of examRows) {
    const label =
      exam.title?.trim() ||
      (exam.source === "AI_GENERATED" && exam.documentType
        ? `Documento ${exam.documentType}`
        : "Exame/documento");
    const summary = exam.aiSummary?.trim()
      ? sanitizeText(exam.aiSummary).slice(0, CHAT_MAX_CHARS_PER_EXAM)
      : "(Arquivo na pasta sem resumo IA — peça «analise o exame X» no chat.)";
    const piece = budget.take(
      "T3_exams",
      `--- ${label} (${dateLabel(exam.createdAt)}) ---\n`,
      summary,
      160,
    );
    if (piece) examChunks.push(piece);
    if (budget.room("T3_exams") < 160) break;
  }
  const examsBlock = examChunks.join("\n\n") || "(Nenhum exame/documento na pasta.)";

  // ── T3 (medicamentos estruturados das evoluções) ──
  const medicationChunks: string[] = [];
  for (const ev of evRows) {
    const stored = coerceMedicationsAndSupplementsForReview(ev.medicationsAndSupplements);
    if (!medicationsAndSupplementsHasContent(stored)) continue;
    const text = formatMedicationsAndSupplementsForDocument(stored);
    if (!text) continue;
    const piece = budget.take(
      "T3_exams",
      `--- Medicamentos/Suplementos (evolução ${dateLabel(ev.date)}) ---\n`,
      sanitizeText(text).slice(0, CHAT_MAX_CHARS_PER_EXAM),
      120,
    );
    if (piece) medicationChunks.push(piece);
    if (budget.room("T3_exams") < 120) break;
  }
  const medicationsBlock =
    medicationChunks.join("\n\n") ||
    "(Sem medicamentos ou suplementos estruturados nas evoluções recentes.)";

  // ── T2 (métricas) ──
  const metricChunks: string[] = [];
  for (const m of metricRows) {
    const unit = m.unit?.trim() ? ` ${m.unit.trim()}` : "";
    const reason = m.reasoning?.trim()
      ? ` — ${sanitizeText(m.reasoning).slice(0, 180)}`
      : "";
    const piece = budget.take(
      "T2_chart",
      `• ${dateLabel(m.date)}: `,
      `${m.name} = ${m.value}${unit}${reason}`,
      60,
    );
    if (piece) metricChunks.push(piece);
    if (budget.room("T2_chart") < 60) break;
  }
  const metricsBlock =
    metricChunks.join("\n") || "(Sem métricas clínicas estruturadas registradas.)";

  // ── T4 (consultas gravadas) ──
  const consultationChunks: string[] = [];
  for (const row of consultationRows) {
    const source =
      row.sourceType === "exam_ocr"
        ? "exame/laudo"
        : row.sourceType === "consultation_bundle"
          ? "consulta gravada + anexos"
          : row.sourceType === "consultation_audio"
            ? "consulta gravada"
            : "registro";
    const structured = (row.structured ?? {}) as ConsultationStructured;
    const header = `--- ${dateLabel(row.createdAt)} · ${source} ---\n`;
    const body = [
      ...consultationTurnSummary(structured),
      sanitizeText(row.translatedExplanation).slice(0, 4000),
    ]
      .filter(Boolean)
      .join("\n");
    const piece = budget.take("T4_consultation", header, body, 300);
    if (piece) consultationChunks.push(piece);
    if (budget.room("T4_consultation") < 300) break;
  }
  const consultationBlock = consultationChunks.length
    ? consultationChunks.join("\n\n")
    : "(Nenhuma consulta gravada pelo paciente ligada a esta ficha.)";

  // ── T5 (relatos do paciente) ──
  // O bloco agora separa TENDÊNCIA por domínio (água, alimentação, urina,
  // fezes/Bristol, sono, dor, medicação, humor) do texto literal. Regras
  // determinísticas só — o modelo não deduz medida que o paciente não deu.
  const journalEntries = journalRows
    .map((entry) => ({
      dateLabel: dateLabel(entry.createdAt),
      sourceLabel: journalSourceLabel(
        entry.source === "audio" || entry.source === "mixed" ? entry.source : "text",
      ),
      body: sanitizeText(journalBodyForDisplay(entry).text),
      // Coluna `domains` (migração 20261118190000) > marcador legado no body.
      structured: resolveJournalDomains(entry),
    }))
    .filter((entry) => entry.body.length > 0);

  const journalText = formatJournalDomainTierBlock({ entries: journalEntries });
  const journalBlock =
    budget.take(
      "T5_journal",
      `${tierHeader("T5_journal")}\n`,
      journalText,
      200,
    ) ?? journalText;

  // ── T6 (check-in diário) ──
  const dailyViews = dailyRows.map((row) =>
    toDailyHealthCheckView({
      ...row,
      wearableSyncedAt: row.wearableSyncedAt,
      lifeStageCheck: row.lifeStageCheck,
    }),
  );
  const dailyText = formatDailyHealthTierBlock(dailyViews);
  const dailyHealthBlock =
    budget.take("T6_daily", `${tierHeader("T6_daily")}\n`, dailyText, 200) ?? dailyText;

  return {
    patientId: patient.id,
    name: patient.name,
    age: patient.age,
    diagnosis: patient.diagnosis,
    clinicalSummary: patient.clinicalSummary?.trim() || null,
    highlightsBullets: highlights?.bullets ?? [],
    evolutionCount: patient._count.evolutions,
    examCount: patient._count.exams,
    evolutionBlock,
    examsBlock,
    medicationsBlock,
    metricsBlock,
    consultationBlock,
    journalBlock,
    dailyHealthBlock,
    degradedTiers: budget.degradedByPriority(),
    hasConsultationRecordings: consultationChunks.length > 0,
    hasDailyCheckins: dailyViews.length > 0,
  };
}

/**
 * Anexa o bloco de BUSCA NO HISTÓRICO LONGO (tier `T3.5_retrieval`).
 *
 * Chamado só quando a pergunta tem cara de consulta histórica (ou traz domínio
 * explícito) — varrer o banco em toda mensagem seria desperdício. O bloco entra
 * entre T3 e T4 no prompt final; se a busca falhar, devolvemos `context: {}` e o
 * contexto segue igual ao de antes.
 */
export type PatchContext = Partial<Pick<PatientChatContext, "retrievalBlock" | "hasRetrieval">>;

export async function attachHistoryRetrieval(params: {
  /** Perfil de saúde já resolvido; se omitido, é resolvido pelo paciente do chat. */
  healthProfileId?: string | null;
  chartPatientId: string;
  tenantUserId: string;
  chartEmail?: string | null;
  question: string;
  context: PatientChatContext;
}): Promise<{ block: string | null; context: PatchContext }> {
  const { shouldRetrieveHistory } = await import("./retrieval-intent");
  const intent = shouldRetrieveHistory(params.question);
  if (!intent.retrieve) return { block: null, context: {} };

  let healthProfileId = params.healthProfileId ?? null;
  if (!healthProfileId) {
    try {
      healthProfileId = await resolveLinkedHealthProfileId({
        tenantUserId: params.tenantUserId,
        chartPatientId: params.chartPatientId,
        chartEmail: params.chartEmail ?? null,
      });
    } catch {
      healthProfileId = null;
    }
  }
  if (!healthProfileId) return { block: null, context: {} };

  const { retrievePatientHistory } = await import("./history-retrieval-query");
  const result = await retrievePatientHistory({
    healthProfileId,
    question: params.question,
    domains: intent.domains,
    sinceMonths: intent.sinceMonths,
  });
  if (!result.block) return { block: null, context: {} };
  return {
    block: result.block,
    context: { retrievalBlock: result.block, hasRetrieval: true },
  };
}

export function formatChatHistoryForPrompt(messages: ChatHistoryMessage[]): string {
  if (messages.length === 0) return "(Sem mensagens anteriores nesta conversa.)";
  return messages
    .map((m) => {
      const label = m.role === "user" ? "Profissional" : ESTER_AGENT_NAME;
      return `[${label}]: ${sanitizeText(m.content).slice(0, 4000)}`;
    })
    .join("\n\n");
}

export function buildClinicalChatSystemInstruction(
  profession?: string | null,
  withEvidence = false,
  evidenceQuotaExceeded = false,
  withOnDemandExam = false,
  withAgendaFinance = false,
  hierarchy?: {
    hasConsultationRecordings?: boolean;
    hasDailyCheckins?: boolean;
    hasRetrieval?: boolean;
  },
): string {
  const prof = profession?.trim() ? ` O profissional é ${profession.trim()}.` : "";
  let rule = 7;
  const nextRule = () => ++rule;
  const evidenceRules = withEvidence
    ? `
${nextRule()}. Quando houver bloco EVIDÊNCIA EXTERNA, cite apenas essas referências numeradas [1], [2]… Não invente estudos nem URLs.
${nextRule()}. Diferencie claramente o que vem do prontuário do que vem da literatura externa.`
    : "";
  const quotaRules = evidenceQuotaExceeded
    ? `
${nextRule()}. A pergunta pede literatura, mas o limite mensal de buscas de evidência foi atingido. Responda só com o prontuário, a voz do paciente e o histórico desta conversa.
${nextRule()}. Informe brevemente que as referências externas não foram consultadas neste mês e que o limite renova no próximo mês civil (UTC).`
    : "";
  const examRules = withOnDemandExam
    ? `
${nextRule()}. Há bloco ANÁLISE SOB DEMANDA DO EXAME: use apenas achados extraídos do arquivo nesta mensagem; não invente valores de laboratório ou laudo.`
    : "";
  const agendaFinanceRules = withAgendaFinance
    ? `
${nextRule()}. Há bloco(s) AGENDA e/ou FINANCEIRO DO PACIENTE injetados porque o profissional usou termos explícitos (marcação, pagamento, pacote, etc.). Use apenas esses dados administrativos; não invente horários, valores ou sessões.`
    : "";
  return `${ESTER_SYSTEM_IDENTITY} Você apoia a decisão clínica com base no prontuário e na voz do paciente.${prof}

${buildInformationHierarchyRules({
  audience: "professional",
  hasConsultationRecordings: hierarchy?.hasConsultationRecordings,
  hasDailyCheckins: hierarchy?.hasDailyCheckins,
  hasRetrieval: hierarchy?.hasRetrieval,
})}

Regras obrigatórias:
1. Use as fontes do contexto respeitando a ORDEM DE AUTORIDADE descrita acima: consulta gravada / evolução / prontuário (relato direto do profissional) ${
    ">"
  } diretrizes e meta-análises ${
    ">"
  } laudos de exames ${
    ">"
  } relato do paciente ${
    ">"
  } check-in ${
    ">"
  } esta conversa. Ficha (T2) é identificação/contexto, não fonte de conduta. Quando duas fontes divergirem, diga que divergem — não escolha em silêncio.
2. Não invente diagnósticos, exames, medicamentos ou datas que não constem no contexto.
3. Não prescreva tratamentos nem substitua o julgamento clínico do profissional.
4. Responda em português brasileiro, com clareza e objetividade; pode usar markdown leve (listas, negrito).
5. Ao final, inclua uma linha de aviso: "*Apoio à decisão clínica — valide com seu julgamento profissional.*"
6. Se a pergunta não puder ser respondida com o contexto disponível, diga explicitamente o que falta.
7. Agenda e financeiro do paciente NÃO fazem parte do contexto padrão — só aparecem quando o profissional pede explicitamente (marcações, pagamento, pacote, etc.).${evidenceRules}${quotaRules}${examRules}${agendaFinanceRules}`.trim();
}

function tierSection(
  tier: ContextTier,
  body: string,
  detail?: string,
  degraded = false,
): string {
  const note = degraded ? " (bloco truncado por orçamento)" : "";
  return `${tierHeader(tier, `${detail ?? ""}${note}`.replace(/^ — $/, ""))}
${body}`;
}

export function buildClinicalChatUserPrompt(
  context: PatientChatContext,
  history: ChatHistoryMessage[],
  userQuestion: string,
  evidenceCitations: ClinicalChatCitation[] = [],
  onDemandExam: OnDemandExamAnalysisBlock | null = null,
  onDemandExamNote: string | null = null,
  agendaBlock: string | null = null,
  financeBlock: string | null = null,
): string {
  const diag = context.diagnosis?.trim();
  const agePart = context.age?.trim() || "não informada";
  const degraded = new Set(context.degradedTiers);

  const chartHeader = `Ficha do paciente:
- Nome: ${context.name}
- Idade: ${agePart}
${diag ? `- Diagnóstico na ficha: ${diag}` : ""}
- Total de evoluções: ${context.evolutionCount}
- Arquivos na pasta Exames: ${context.examCount}`;

  const tierBlocks = [
    tierSection("T1_evolution", context.evolutionBlock, "mais recente primeiro", degraded.has("T1_evolution")),
    tierSection("T2_chart", `${chartHeader}\n\nMétricas (Evolução Visual):\n${context.metricsBlock}`, undefined, degraded.has("T2_chart")),
    tierSection("T3_exams", `${context.examsBlock}\n\nMedicamentos e suplementos:\n${context.medicationsBlock}`, undefined, degraded.has("T3_exams")),
    // Sem busca no histórico, a string vazia cai no `.filter(Boolean)` de
    // `tierBlocks` abaixo e o tier T3.5 simplesmente não aparece.
    context.retrievalBlock
      ? tierSection(
          "T3.5_retrieval",
          context.retrievalBlock,
          "busca fora da janela recente — cite a data",
          degraded.has("T3.5_retrieval"),
        )
      : "",
    tierSection("T4_consultation", context.consultationBlock, "turnos [P:] profissional · [A:] paciente", degraded.has("T4_consultation")),
    tierSection("T5_journal", context.journalBlock, "domínios: água · alimentação · urina · fezes · sono", degraded.has("T5_journal")),
    tierSection("T6_daily", context.dailyHealthBlock, undefined, degraded.has("T6_daily")),
    tierSection("T7_chat_history", formatChatHistoryForPrompt(history), undefined, degraded.has("T7_chat_history")),
  ].filter(Boolean);

  const evidenceBlock =
    evidenceCitations.length > 0
      ? tierSection(
          "T8_evidence",
          formatEvidenceBlockForPrompt(evidenceCitations),
          "cite só estas referências",
        )
      : "";

  const onDemandExamBlock = onDemandExam
    ? `ANÁLISE SOB DEMANDA DO EXAME SOLICITADO (leitura do arquivo nesta mensagem):
--- ${onDemandExam.title} (${onDemandExam.dateLabel}) ---
${onDemandExam.analysisText}`
    : onDemandExamNote
      ? `NOTA SOBRE ANÁLISE DE EXAME SOLICITADA:\n${onDemandExamNote}`
      : "";

  const agendaFinanceBlocks = [agendaBlock, financeBlock].filter(Boolean).join("\n\n");

  const degradationNote = context.degradedTiers.length
    ? `\nAviso de orçamento: bloco(s) truncado(s) — ${context.degradedTiers
        .map((t) => `${t} (${CONTEXT_TIER_LABEL[t]})`)
        .join(", ")}. Diga ao profissional o que ficou de fora se a pergunta depender disso.\n`
    : "";

  return `${tierBlocks.join("\n\n")}
${degradationNote}
${evidenceBlock}

${onDemandExamBlock}

${agendaFinanceBlocks}

Pergunta atual do profissional:
${sanitizeText(userQuestion)}`.trim();
}
