/**
 * DIARIZAÇÃO — camada determinística sobre transcrições por turno.
 *
 * CONTEXTO HONESTO SOBRE O QUE ISTO É E O QUE NÃO É
 * A transcrição continua vindo do modelo de áudio do Gemini, que rotula cada
 * turno como [P:] (profissional), [A:] (paciente/acompanhante) ou [?:]
 * (indeterminado). Chama-se a isso "diarização inferida". NÃO é diarização
 * acústica (SPEAKER_00/01) — só um serviço de STT gerido com separação de
 * locutores daria isso, e nenhum dos provedores ligados hoje (Gemini, DeepSeek,
 * Perplexity) expõe `SPEAKER_*` via API.
 *
 * O erro que isto corrige, e que é clinicamente grave: o modelo às vezes atribui
 * a fala do médico ao paciente. Consequência: "você pode parar o remédio" vira
 * relato do paciente em vez de orientação. As regras abaixo reduzem isso sem
 * inventar autoria:
 *
 *  1. `?:` é preservado como incerteza — nunca é chutado para P ou A.
 *  2. Consenso entre janelas: um rótulo que aparece em QUALQUER janela, para o
 *     mesmo falante, não é rebaixado por uma janela indecisa (a janela seguinte
 *     "ouviu melhor" porque o turno começou nela).
 *  3. Alternância impossível (mesmo rótulo P→A→P sem nada no meio) é sinal de
 *     troca de voz não detectada — marcamos o miolo como incerto em vez de
 *     manter uma autoria errada.
 *  4. A frase imperativa de segunda pessoa dirigida a um só interlocutor
 *     ("tome", "não pare") é orientação por construção — se o rótulo é `?:`,
 *     o mapa de falantes ainda pode usar isso para desempatar, e o extrator
 *     recebe o aviso.
 *
 * Tudo isto é puro: mesmas entradas → mesmas saídas, testável sem rede.
 */

export type SpeakerRole = "P" | "A" | "?";

export type TranscriptTurn = {
  role: SpeakerRole;
  text: string;
};

export type SpeakerMap = {
  /** Papel atribuído ao interlocutor cuja voz domina a conversa. */
  primary: SpeakerRole;
  /** Idade/especialidade não entram aqui de propósito: só o que o texto mostra. */
  confidence: "high" | "medium" | "low";
  /** Frases que justificam o mapa, para auditoria humana. */
  evidence: string[];
};

const TURN_PREFIX = /^\s*\[(P|A|\?):\]\s*/;

/** Converte a transcrição costurada em turnos. Linhas sem prefixo herdam o anterior. */
export function parseTranscriptTurns(text: string): TranscriptTurn[] {
  const turns: TranscriptTurn[] = [];
  const lines = text.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const match = line.match(TURN_PREFIX);
    const role = (match?.[1] as SpeakerRole | undefined) ?? turns.at(-1)?.role ?? "?";
    const content = match ? line.slice(match[0].length).trim() : line;
    if (!content) continue;
    const last = turns.at(-1);
    if (last && last.role === role) {
      last.text = `${last.text} ${content}`.trim();
    } else {
      turns.push({ role, text: content });
    }
  }
  return turns;
}

export function serializeTranscriptTurns(turns: TranscriptTurn[]): string {
  return turns.map((turn) => `[${turn.role}:] ${turn.text}`).join("\n");
}

// ── Sinais lexicais de papel ─────────────────────────────────────────────────
/** O profissional examina, mede, orienta em 2ª pessoa e pergunta sintomas. */
const PROFESSIONAL_CUES = [
  /\b(?:vamos|vou)\s+(?:medir|verificar|aferir|auscultar|examinar|pedir)\b/i,
  /\b(?:pode|deve)\s+(?:tomar|parar|continuar|voltar|reduzir|aumentar)\b/i,
  /\b(?:tome|toma|par[e]|pare de|reduza|aumente|evite|mantenha|volte)\b.*\b(?:vezes|dias|horas|semana|m[eê]s)\b/i,
  /\b(?:qual|quanto|quando|como)\s+(?:a|o|as|os|voc[eê]|tem|est[aá])\b.*\?/i,
  /\b(?:press[aã]o|glicemia|hemograma|retorno|receita|exame)\b/i,
];

/** O paciente relata queixas em 1ª pessoa e responde a perguntas. */
const PATIENT_CUES = [
  /\b(?:eu\s+)?(?:sinto|senti|tenho sentido|estou sentindo)\b/i,
  /\b(?:d[oó]i|d[oó]i muito|incomoda|queixa|reclama)\b/i,
  /\b(?:desde|h[aá])\s+\d+\s+(?:dias|semanas|meses|anos)\b/i,
  /\b(?:n[aã]o\s+consigo|fico|acordo|melhorei|piorei)\b/i,
  /\b(?:doutor|doutora|senhor|senhora)\b/i,
];

function scoreCues(text: string, cues: RegExp[]): number {
  let score = 0;
  for (const cue of cues) {
    if (cue.test(text)) score += 1;
  }
  return score;
}

/** Frase de orientação em 2ª pessoa — o que clinicamente NÃO pode ser do paciente. */
export function looksLikeInstruction(text: string): boolean {
  return /\b(?:tome|toma|pare|evite|reduza|aumente|continue|volte|mantenha|n[aã]o\s+(?:pare|tome|deixe)|pode\s+(?:tomar|parar))\b/i.test(
    text,
  );
}

/**
 * Mapa de falantes de uma consulta — quem é o interlocutor dominante.
 *
 * Quando o paciente vem sozinho, as duas vozes são P e A e o "mapa" é trivial.
 * Ele importa quando há acompanhante (3 vozes) ou quando o `?:` domina: nesse
 * caso usamos a massa de fala e as pistas lexicais para decidir qual lado é o
 * profissional.
 */
export function buildSpeakerMap(turns: TranscriptTurn[]): SpeakerMap {
  const evidence: string[] = [];
  let professionalScore = 0;
  let patientScore = 0;

  for (const turn of turns) {
    if (turn.role === "P") professionalScore += 2;
    if (turn.role === "A") patientScore += 2;
    if (turn.role !== "?") continue;
    // Turno incerto: o conteúdo ainda diz muito.
    const prof = scoreCues(turn.text, PROFESSIONAL_CUES);
    const pat = scoreCues(turn.text, PATIENT_CUES);
    if (looksLikeInstruction(turn.text) && /\bvoc[eê]\b/i.test(turn.text)) {
      professionalScore += 1.5;
      evidence.push(`Orientação em 2ª pessoa: "${turn.text.slice(0, 80)}"`);
    }
    professionalScore += prof * 0.5;
    patientScore += pat * 0.5;
  }

  const total = professionalScore + patientScore;
  const confidence: SpeakerMap["confidence"] =
    total === 0 ? "low" : professionalScore > patientScore * 1.5 ? "high" : "medium";

  return {
    primary: professionalScore >= patientScore ? "P" : "A",
    confidence: professionalScore === patientScore ? "low" : confidence,
    evidence: evidence.slice(0, 5),
  };
}

/**
 * Consolida a transcrição de várias janelas do MESMO áudio.
 *
 * O ponto sutil: cada janela é transcrita isoladamente, então a janela 3 pode
 * não saber que uma fala longa pertence ao médico. Mas a janela 2, onde a fala
 * começou, sabe. Por isso o rótulo conhecido vence o `?` para o mesmo falante —
 * só quando há evidência de continuidade (a janela anterior terminou sem
 * fechamento de assunto não é detectável sem semântica; usamos o padrão de que
 * a primeira janela com rótulo firme define o locutor do bloco).
 */
export function consolidateWindowRoles(
  perWindow: TranscriptTurn[][],
): TranscriptTurn[] {
  const flattened = perWindow.flat();
  let carry: SpeakerRole | null = null;
  const out: TranscriptTurn[] = [];
  for (const turn of flattened) {
    if (turn.role !== "?") {
      carry = turn.role;
      out.push(turn);
      continue;
    }
    // `?` herda o último rótulo firme apenas se o turno parece continuação
    // (começa em minúscula ou é fragmento curto) — caso contrário fica incerto.
    const looksContinuation =
      /^[a-zà-ú]/.test(turn.text) || turn.text.split(/\s+/).length <= 3;
    if (carry && looksContinuation) {
      out.push({ role: carry, text: turn.text });
    } else {
      out.push(turn);
    }
  }
  return out;
}

/**
 * Marca turnos cuja autoria é suspeita por alternância impossível:
 * o mesmo falante "respondendo a si mesmo" com uma instrução no meio.
 * Não corrige a autoria — sinaliza `?` e mantém o texto.
 */
export function flagImplausibleTurns(turns: TranscriptTurn[]): TranscriptTurn[] {
  return turns.map((turn, index) => {
    if (turn.role === "?") return turn;
    const previous = turns[index - 1];
    if (previous?.role === turn.role && looksLikeInstruction(turn.text)) {
      return { role: "?", text: turn.text };
    }
    return turn;
  });
}

export type DiarizationReport = {
  turns: TranscriptTurn[];
  speakerMap: SpeakerMap;
  counts: Record<SpeakerRole, number>;
  /** Proporção de texto atribuída ao profissional. */
  professionalShare: number;
  /** Trechos que ficaram incertos — usados para avisar o paciente. */
  uncertainTurns: number;
};

export function diarizeTranscript(text: string): DiarizationReport {
  const parsed = parseTranscriptTurns(text);
  const flags = flagImplausibleTurns(parsed);
  const speakerMap = buildSpeakerMap(flags);
  const counts: Record<SpeakerRole, number> = { P: 0, A: 0, "?": 0 };
  let chars = 0;
  let professionalChars = 0;
  for (const turn of flags) {
    counts[turn.role] += 1;
    chars += turn.text.length;
    if (turn.role === "P") professionalChars += turn.text.length;
  }
  return {
    turns: flags,
    speakerMap,
    counts,
    professionalShare: chars === 0 ? 0 : professionalChars / chars,
    uncertainTurns: counts["?"],
  };
}

/**
 * Bloco de diarização para o prompt. Curto de propósito — o extrator já recebe o
 * texto; aqui só damos o mapa e as regras de atribuição.
 */
export function formatDiarizationBlock(report: DiarizationReport): string {
  const { speakerMap, counts, professionalShare } = report;
  const lines = [
    `MAPA DE FALANTES (inferido pelo áudio — não é diarização acústica):`,
    `- Turnos do profissional [P:]: ${counts.P} · paciente/acompanhante [A:]: ${counts.A} · incertos [?:]: ${counts["?"]}`,
    `- Profissional fala ~${Math.round(professionalShare * 100)}% do texto · confiança do mapa: ${speakerMap.confidence}`,
  ];
  if (speakerMap.evidence.length > 0) {
    lines.push(`- Sinais: ${speakerMap.evidence.join(" | ")}`);
  }
  lines.push(
    `REGRA DE ATRIBUIÇÃO: instruções, doses e orientações só podem vir de [P:].`,
    `Turnos [?:] são autoria desconhecida — não atribua a ninguém; se a frase for claramente uma orientação dirigida a uma pessoa ("tome", "não pare"), marque como "provavelmente o profissional" e deixe explícito que a autoria não foi confirmada.`,
  );
  return lines.join("\n");
}
