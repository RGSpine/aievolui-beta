/**
 * HIERARQUIA DE INFORMAÇÃO — Ester (chat clínico do profissional).
 *
 * O contexto não é uma pilha "mais recente primeiro". É um conjunto de TIERS
 * com prioridade declarada, orçamento próprio e regra de corte explícita.
 * Quando o orçamento total aperta, corta-se o tier de MENOR prioridade — não o
 * último que chegou.
 *
 * Escala de confiança (de onde vem o dado), do mais forte ao mais fraco:
 *
 *  T1  Prontuário assinado pelo profissional   — Evolution (revisada por humano)
 *  T2  Estrutura da ficha                      — diagnóstico, resumo, tópicos, métricas
 *  T3  Exames na pasta                         — PatientExam.aiSummary (derivado do arquivo)
 *  T4  Orientação dita na consulta gravada     — ClinicalSummary (B2C) + anexos
 *  T5  Relato do próprio paciente              — HealthJournalEntry / linha do cuidado
 *  T6  Check-in diário e wearables             — DailyHealthCheck (numérico, auto-declarado)
 *  T7  Conversa atual                          — histórico do chat (não é dado clínico)
 *  T8  Literatura externa                      — PubMed / Perplexity (evidência, não fato do caso)
 *
 * Regras de conflito:
 *  1. Dado de confiança MAIOR vence dado de MENOR quando descrevem o mesmo fato.
 *  2. O que o PACIENTE diz NÃO reescreve o prontuário; só pode abrir uma
 *     pergunta ao profissional ("no relato de 12/11 o paciente diz X").
 *  3. Check-in numérico é sinal, nunca diagnóstico; ausência não é falha.
 *  4. Literatura ilustra o caso; nunca substitui dado do paciente.
 *  5. Todo bloco no prompt leva o rótulo do tier + data, para o modelo poder
 *     citar a origem ("segundo a evolução de 03/11…") e o profissional auditar.
 */

/** Prioridade de inclusão. Menor número = mais importante.
 *
 * ATENÇÃO: esta ordem é de ORÇAMENTO (quem fica quando o espaço aperta), não de
 * AUTORIDADE. A autoridade é o `source-weights.ts` — lá a consulta gravada tem o
 * mesmo peso do prontuário e a evidência de alto valor fica acima do laudo.
 * Consulta tem rank 4 aqui apenas porque é verbosa e precisa ceder antes do
 * prontuário, mas pesa 1.0 como o prontuário na resolução de conflito.
 */
export const CONTEXT_TIERS = [
  "T1_evolution",
  "T2_chart",
  "T3_exams",
  "T3.5_retrieval",
  "T4_consultation",
  "T5_journal",
  "T6_daily",
  "T7_chat_history",
  "T8_evidence",
] as const;

export type ContextTier = (typeof CONTEXT_TIERS)[number];

export const CONTEXT_TIER_RANK: Record<ContextTier, number> = {
  T1_evolution: 1,
  T2_chart: 2,
  T3_exams: 3,
  // Busca no histórico: entra depois dos exames, antes da consulta gravada por
  // ser DADO RECUPERADO POR BUSCA (pode ter falso positivo), não registro atual.
  "T3.5_retrieval": 3.5,
  T4_consultation: 4,
  T5_journal: 5,
  T6_daily: 6,
  T7_chat_history: 7,
  T8_evidence: 8,
};

/**
 * Ordem de AUTORIDADE para conflito de conteúdo (do mais forte ao mais fraco).
 * Diferente de `CONTEXT_TIER_RANK`: aqui a consulta gravada empata com o
 * prontuário (ambos são fala do profissional sobre este paciente) e a evidência
 * de alto valor fica acima do laudo. Ver `source-weights.ts`.
 */
export const TIER_AUTHORITY_ORDER: readonly ContextTier[] = [
  "T1_evolution",
  "T4_consultation",
  "T8_evidence",
  "T3_exams",
  "T5_journal",
  "T3.5_retrieval",
  "T6_daily",
  "T7_chat_history",
  "T2_chart",
] as const;

/** Rótulo legível que vai no prompt (o modelo cita isto nas respostas). */
export const CONTEXT_TIER_LABEL: Record<ContextTier, string> = {
  T1_evolution: "Prontuário do profissional (evolução assinada)",
  T2_chart: "Ficha do paciente",
  T3_exams: "Exames na pasta (resumo IA do arquivo)",
  "T3.5_retrieval": "Busca no histórico longo (fora da janela recente)",
  T4_consultation: "Consulta gravada pelo paciente",
  T5_journal: "Relato do próprio paciente",
  T6_daily: "Check-in diário / wearables",
  T7_chat_history: "Esta conversa",
  T8_evidence: "Evidência externa (PubMed/Perplexity)",
};
/**
 * Orçamento por tier, em caracteres. O total efetivo continua limitado por
 * `CHAT_TOTAL_BUDGET`; estes valores são TETO por bloco (evitam que um tier
 * monopolize a janela) e PISO quando `withFloors` está ligado.
 */
export const CONTEXT_TIER_BUDGET: Record<ContextTier, number> = {
  T1_evolution: 16_000,
  T2_chart: 3_000,
  T3_exams: 6_000,
  "T3.5_retrieval": 3_500,
  T4_consultation: 10_000,
  T5_journal: 6_000,
  T6_daily: 2_500,
  T7_chat_history: 6_000,
  T8_evidence: 4_000,
};

/**
 * Fração do orçamento garantida para os tiers de CONFIANÇA CLÍNICA
 * (T1–T4) antes de ceder espaço a relato, check-in, histórico e literatura.
 */
export const CLINICAL_TIERS_RESERVED_SHARE = 0.7;

/**
 * Piso de caracteres por tier — implementa o `withFloors` que só existia no
 * comentário. Um tier com piso garantido NÃO cede abaixo deste valor, mesmo com
 * o total apertado: o prontuário perde resolução antes de perder a existência.
 *
 * Só T1–T4 têm piso: são os que sustentam a verdade clínica. Relato, check-in e
 * literatura podem degradar até sumir — mas a degradação precisa ser avisada
 * (`degradedByPriority`), nunca silenciosa.
 */
export const CONTEXT_TIER_FLOOR: Partial<Record<ContextTier, number>> = {
  T1_evolution: 2_500,
  T2_chart: 600,
  T3_exams: 1_200,
  T4_consultation: 1_500,
};

export function tierHeader(tier: ContextTier, detail?: string): string {
  const suffix = detail?.trim() ? ` — ${detail.trim()}` : "";
  return `[${tier} · ${CONTEXT_TIER_LABEL[tier]}${suffix}]`;
}

/**
 * Regras que entram no system instruction para o modelo respeitar a hierarquia.
 * Mantido no código (e não solto no texto do prompt) para ser testável e
 * reaproveitado pelo assistente B2C com as inversões de papel.
 */
export function buildInformationHierarchyRules(options?: {
  audience?: "professional" | "patient";
  hasConsultationRecordings?: boolean;
  hasDailyCheckins?: boolean;
  /** Bloco T3.5 presente no prompt (busca no histórico longo). */
  hasRetrieval?: boolean;
}): string {
  const audience = options?.audience ?? "professional";
  if (audience === "patient") {
    return `HIERARQUIA DA FONTE (siga nesta ordem de confiança):
1. O que o profissional de saúde orientou na consulta gravada ou no laudo é a fonte mais forte.
2. Depois: o panorama consolidado do mapa.
3. Depois: os seus próprios relatos.
4. Por último: check-in diário, wearables e a sua percepção de agora.
Regras:
- O que você relata não reescreve a orientação do profissional. Se houver diferença, aponte: «na consulta de DD/MM o profissional orientou X; no seu relato de DD/MM aparece Y».
- Check-in (água, sono, urina, fezes) é sinal, não diagnóstico. Ausência não é falha.
- Nos seus relatos, alguns números são estimados a partir do que você falou («3 copos» → cerca de 750 ml). Quando o número for estimado, diga «pelos relatos, algo em torno de…» em vez de tratar como medição exata.
- «Sem relato» de um assunto (ex.: fezes) não significa que está tudo bem nem que está tudo mal — significa que você não contou ainda. Se for útil, pergunte.
- Quando citar um dado, diga de onde veio e a data (ex.: «no relato de 12/11»).`;
  }
  return `HIERARQUIA DA FONTE — autoridade, do mais forte ao mais fraco:
1. Consulta gravada (T4) / evolução (T1) / prontuário (T2) — é o relato DIRETO do profissional que atendeu este paciente. É a verdade clínica deste caso.
2. Diretrizes, revisões sistemáticas e meta-análises (T8) — evidência de alto valor, que ancora a CONDUTA.
3. Laudos de exames (T3) — descrevem o que o exame mostrou; a interpretação é do profissional.
4. Relatos do paciente (T5) e check-in diário (T6) — o dado mais NOVO, mas a autoridade mais fraca. Esta conversa (T7) não é dado clínico.
Regras:
- Conflito: a fonte de cima prevalece, MAS diga que houve divergência e cite as duas com data. Nunca escolha em silêncio quando os pesos são próximos.
- Evidência (T8) ancora o que DEVE ser feito; ela não sobrescreve o que ACONTECEU com este paciente. Se a diretriz contradiz a conduta do profissional, aponte a divergência e não a corrija sozinho.
- O relato é a fonte mais fraca em autoridade e a mais NOVA em tempo: ele pode trazer algo que não existia na consulta. Compare-o sempre com o top tier antes de responder — ver bloco COMPARATIVO DO RELATO, quando presente.
${options?.hasRetrieval ? "- T3.5 é BUSCA no histórico longo, fora da janela recente: pode ter falso positivo. Só use o item quando ele responder à pergunta; cite a data e diga que veio da busca. Se a busca não trouxer nada, diga que o histórico recuperado não tem registro — nunca conclua que o paciente não teve o sintoma.\n" : ""}${options?.hasConsultationRecordings ? "- Em T4, respeite o turno: [P:] é o profissional de saúde, [A:] é o paciente/acompanhante. Orientação só conta como orientação quando vem do [P:].\n" : ""}- Nunca trate relato do paciente (T5) como achado clínico nem o promova a diagnóstico; use-o como sinal e como pergunta.
- Em T5, o bloco vem dividido em domínios (água, alimentação, urina, fezes/Bristol, sono, dor, medicação, humor). Medida marcada «estimado» foi inferida de linguagem leiga («3 copos» → 750 ml) e não é medição: trate-a como aproximação e ancore no texto literal. «Sem relato» significa que o paciente não falou daquele domínio — nunca leia como zero nem como ausência de sintoma.
${options?.hasDailyCheckins ? "- Em T6, a métrica numérica é auto-declarada: use para tendência e aderência (ex.: água abaixo da meta), nunca como exame.\n" : ""}- Em conflito entre tiers, prevaleça o tier de maior autoridade (consulta/prontuário > evidência de alto valor > laudo > relato) e diga que houve divergência.
- T8 só ancora o raciocínio com guideline/meta-análise/revisão sistemática; referência de tipo inferior é contexto fraco e nunca vira afirmação sobre este caso sem citar a referência numerada.
- Ao afirmar algo do paciente, ancore na origem e na data (ex.: «segundo a evolução de 03/11…», «no relato de 12/11…»).`;
}
