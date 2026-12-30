/**
 * Métricas agregadas e anônimas da plataforma (uso administrativo e prova social).
 *
 * Regras rígidas:
 * - NUNCA retorna dados identificáveis de paciente (nenhum campo de Patient,
 *   PatientExam individual, conteúdo clínico, nome, CPF, telefone, etc.).
 * - Apenas CONTAGENS agregadas + uma estimativa determinística de tempo
 *   economizado por documento (ver `TIME_SAVED_MINUTES_PER_DOCUMENT`).
 * - Queries rodam com Prisma no servidor; a função deve ser chamada apenas por
 *   Server Actions/rotas que já checaram `ADMIN` (ver `src/app/actions/social-proof.ts`).
 */

import { prisma } from "@/lib/prisma";

/** Janela de "ativo" (dias). */
export const ACTIVE_WINDOW_DAYS = 30;

/**
 * Estimativa determinística de tempo economizado por documento gerado por IA.
 *
 * MÉTODO (explícito, para não parecer inventado):
 * - Base: um documento clínico rascunhado do zero (pedido de exames, atestado,
 *   relatório/laudo curto) leva cerca de 10 min de digitação + formatação +
 *   revisão de dados do cabeçalho/identificação. A IA gera o rascunho; o
 *   profissional revisa e assina — estimamos 2 min de revisão/ajuste.
 * - Tempo economizado por documento = 10 − 2 = 8 minutos.
 *
 * É uma estimativa declarada (não uma medição de cronômetro). Na UI e na API
 * retornamos sempre o `timeSavedMethod` junto do número para quem consumir
 * entender a premissa. Ajustar a constante muda o total linearmente.
 */
export const TIME_SAVED_MINUTES_PER_DOCUMENT = 8;

export const TIME_SAVED_METHOD =
  "Estimativa determinística: 10 min para rascunhar um documento clínico do zero (digitação + formatação + conferência de identificação) menos 2 min de revisão/ajuste do rascunho gerado pela IA = 8 min por documento.";

export type PlatformUsageMetrics = {
  /** Profissionais com conta ativa (`accountStatus = ACTIVE`). */
  professionalsRegistered: number;
  /** Profissionais com conta ativa com ≥1 ação própria nos últimos 30 dias. */
  professionalsActiveLast30d: number;
  /** Documentos gerados por IA (PatientExam com source AI_GENERATED). */
  documentsGenerated: number;
  /** Minutos de áudio processados (evoluções + jobs assíncronos). */
  audioMinutesProcessed: number;
  /** Estimativa de minutos economizados (documentsGenerated × 8). */
  estimatedMinutesSaved: number;
  /** Minutos por documento usados no cálculo. */
  minutesSavedPerDocument: number;
  /** Explicação do método usada acima. */
  timeSavedMethod: string;
  /** Data/hora UTC em que os números foram calculados (para o rodapé da seção). */
  computedAt: string;
};

function startOfUtcDayMinusDays(days: number): Date {
  const now = new Date();
  const cutoff = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  cutoff.setUTCDate(cutoff.getUTCDate() - days);
  return cutoff;
}

/**
 * Calcula todas as métricas agregadas. Só contagens — nenhum campo de paciente
 * é selecionado nem retornado.
 */
export async function getPlatformUsageMetrics(): Promise<PlatformUsageMetrics> {
  const since = startOfUtcDayMinusDays(ACTIVE_WINDOW_DAYS);

  // Documentos gerados por IA: PatientExam.source = AI_GENERATED.
  const [professionalsRegistered, professionalsActive, documentsGenerated] =
    await Promise.all([
      prisma.user.count({ where: { accountStatus: "ACTIVE" } }),
      // Ativo = profissional ACTIVE com algum sinal de uso nos últimos 30 dias.
      // Sinais usados NÃO carregam dados clínicos (só data de atividade):
      // atualização do registro/uso ou criação de paciente (data apenas).
      prisma.user.count({
        where: {
          accountStatus: "ACTIVE",
          OR: [
            { updatedAt: { gte: since } },
            {
              patients: {
                some: { createdAt: { gte: since } },
              },
            },
          ],
        },
      }),
      prisma.patientExam.count({ where: { source: "AI_GENERATED" } }),
    ]);

  // Minutos de áudio: só há duração armazenada de forma persistente nos jobs
  // assíncronos (`EvolutionProcessingJob.requestData.audioDurationSec`).
  // Evoluções síncronas não guardam a duração de forma estruturada; por isso a
  // métrica reflete EXATAMENTE o que está no banco, sem inflar.
  const audioSeconds = await getAudioSecondsFromAsyncJobs();

  const audioMinutesProcessed = Math.round(audioSeconds / 60);
  const estimatedMinutesSaved =
    documentsGenerated * TIME_SAVED_MINUTES_PER_DOCUMENT;

  return {
    professionalsRegistered,
    professionalsActiveLast30d: professionalsActive,
    documentsGenerated,
    audioMinutesProcessed,
    estimatedMinutesSaved,
    minutesSavedPerDocument: TIME_SAVED_MINUTES_PER_DOCUMENT,
    timeSavedMethod: TIME_SAVED_METHOD,
    computedAt: new Date().toISOString(),
  };
}

/**
 * Soma `requestData->>'audioDurationSec'` dos jobs de evolução. Usa SQL cru
 * para nunca trafegar `requestData` (que pode conter conteúdo clínico) para a
 * memória do app. Apenas a soma é lida.
 */
async function getAudioSecondsFromAsyncJobs(): Promise<number> {
  try {
    const rows = await prisma.$queryRaw<
      Array<{ total: bigint | number | null }>
    >`
      SELECT COALESCE(SUM(NULLIF("request_data"->>'audioDurationSec', '')::int), 0) AS total
      FROM "EvolutionProcessingJob"
      WHERE "request_data"->>'audioDurationSec' ~ '^[0-9]+$'
    `;
    const raw = rows[0]?.total ?? 0;
    return typeof raw === "bigint" ? Number(raw) : Number(raw ?? 0);
  } catch {
    // Se a coluna/JSON mudar, a métrica vira 0 em vez de quebrar o painel.
    return 0;
  }
}

/** Apenas os números que podem ir para o site público. */
export type PublicProofStats = {
  professionalsRegistered: number;
  documentsGenerated: number;
  audioMinutesProcessed: number;
};

export function toPublicProofStats(
  m: PlatformUsageMetrics,
): PublicProofStats | null {
  // Só exibimos a seção de números quando há dado real o bastante para ser
  // honesto (pelo menos 1 profissional registrado e 1 documento gerado).
  if (m.professionalsRegistered < 1 || m.documentsGenerated < 1) return null;
  return {
    professionalsRegistered: m.professionalsRegistered,
    documentsGenerated: m.documentsGenerated,
    audioMinutesProcessed: m.audioMinutesProcessed,
  };
}
