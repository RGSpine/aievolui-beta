/**
 * Núcleo puro da diarização remota — sem `fetch`, sem `logger`, sem env.
 *
 * Separado de `consultation-diarization-remote.ts` para poder ser testado no
 * vitest sem resolver alias `@/` nem tocar em variáveis de ambiente. Tudo aqui
 * é determinístico: mesmos segmentos → mesmos turnos.
 */
import {
  type SpeakerMap,
  type TranscriptTurn,
  buildSpeakerMap,
} from "./consultation-diarization";

export type DiarizationProvider = "deepgram" | "openai";

/** Um segmento cru do provedor, já normalizado. */
export type DiarizedSegment = {
  speaker: string;
  start: number;
  end: number;
  text: string;
};

/** Resposta mínima comum aos dois provedores. */
export function parseDiarizedResponse(
  provider: DiarizationProvider,
  payload: unknown,
): DiarizedSegment[] {
  const root = payload as Record<string, unknown> | null;
  if (!root) return [];

  if (provider === "deepgram") {
    const results = root.results as
      | { utterances?: Array<Record<string, unknown>> }
      | undefined;
    const utterances = results?.utterances ?? [];
    return utterances
      .map((utterance) => ({
        speaker: String(utterance.speaker ?? "0"),
        start: Number(utterance.start ?? 0),
        end: Number(utterance.end ?? 0),
        text: String(utterance.transcript ?? "").trim(),
      }))
      .filter((segment) => segment.text.length > 0);
  }

  const segments = (root.segments as Array<Record<string, unknown>> | undefined) ?? [];
  return segments
    .map((segment) => ({
      speaker: String(segment.speaker ?? "0"),
      start: Number(segment.start ?? 0),
      end: Number(segment.end ?? 0),
      text: String(segment.text ?? "").trim(),
    }))
    .filter((segment) => segment.text.length > 0);
}

/**
 * Converte segmentos acústicos em turnos `[P:]/[A:]`.
 *
 * Passos:
 *  1. agrupa segmentos consecutivos do mesmo speaker;
 *  2. ordena falantes por massa de fala — numa consulta, o profissional fala
 *     mais, mas isso NÃO é regra: um paciente queixoso pode falar mais;
 *  3. reavalia com pistas linguísticas (`buildSpeakerMap`) e, se elas forem
 *     `high` na direção contrária, inverte P↔A.
 *
 * Nunca produz `?` a partir de segmento acústico: o provedor sempre sabe quem
 * falou — a incerteza aqui é de PAPEL, não de locutor. A decisão fica auditada
 * em `speakerMap.confidence`.
 */
export function segmentsToTurns(
  segments: DiarizedSegment[],
  options: { expectedSpeakers?: number } = {},
): { turns: TranscriptTurn[]; speakerMap: SpeakerMap } {
  const ordered = [...segments].sort((a, b) => a.start - b.start);
  const charsBySpeaker = new Map<string, number>();
  for (const segment of ordered) {
    charsBySpeaker.set(
      segment.speaker,
      (charsBySpeaker.get(segment.speaker) ?? 0) + segment.text.length,
    );
  }
  const ranked = [...charsBySpeaker.entries()].sort((a, b) => b[1] - a[1]);
  const roleBySpeaker = new Map<string, "P" | "A">();
  ranked.forEach(([speaker], index) => {
    // Com 3 vozes (acompanhante), as duas últimas somam como [A:].
    roleBySpeaker.set(speaker, index === 0 ? "P" : "A");
  });

  const turns: TranscriptTurn[] = [];
  for (const segment of ordered) {
    const role = roleBySpeaker.get(segment.speaker) ?? "?";
    const last = turns.at(-1);
    if (last && last.role === role) {
      last.text = `${last.text} ${segment.text}`.trim();
    } else {
      turns.push({ role, text: segment.text });
    }
  }

  const lexical = buildSpeakerMap(turns);
  if (lexical.confidence === "high" && lexical.primary === "A") {
    for (const turn of turns) {
      turn.role = turn.role === "P" ? "A" : turn.role === "A" ? "P" : turn.role;
    }
  }
  // O mapa final é lexical: depois de qualquer inversão, os turnos já codificam
  // o papel. Se a confiança acabou baixa, ela continua baixa — o extrator recebe
  // a ordem de não atribuir orientação. Não "promovemos" a confiança só porque
  // existe massa de fala: massa não prova papel.
  void options;
  return { turns, speakerMap: buildSpeakerMap(turns) };
}
