/**
 * Relato com DOMÍNIOS: o texto livre continua sendo a fonte, mas o paciente
 * pode declarar medidas estruturadas (água em ml, Bristol, cor da urina, sono)
 * que a heurística de texto nunca conseguiria inferir com precisão.
 *
 * Armazenamento, em duas camadas:
 *  1. **Coluna `HealthJournalEntry.domains` (Json?)** — migração
 *     `20261118190000_journal_entry_domains`. É a fonte da verdade para relatos
 *     novos e para o backfill. `resolveJournalDomains` lê daqui primeiro.
 *  2. **Marcador textual** `⚠ medidas declaradas: …` no `body` — legado. Só é
 *     consultado quando a coluna é `null` (relatos anteriores à migração).
 *     Nada foi reescrito no banco: o histórico continua íntegro.
 */
import {
  BRISTOL_TYPES,
  STOOL_COLORS,
  SLEEP_QUALITY,
  URINE_COLORS,
  WATER_CUP_ML,
} from "@/lib/b2c/daily-health-display";
import { extractJournalDomains, type JournalDomain } from "@/lib/b2c/journal-domains";
import { sanitizeText } from "@/lib/sanitize";
import {
  journalDomainPayloadSchema,
  type JournalDomainPayload,
} from "@/lib/b2c/schemas";

/** Marcador que separa texto livre de medidas declaradas (formato legado). */
export const JOURNAL_DECLARED_MARKER = "⚠ medidas declaradas:";

function labelFor(
  options: ReadonlyArray<{ id: string; label: string }>,
  id: string,
): string {
  return options.find((o) => o.id === id)?.label ?? id;
}

/** Texto humano das medidas declaradas (o médico lê isto no histórico). */
export function formatDeclaredMeasures(
  payload: JournalDomainPayload | undefined,
): string {
  const domains = payload?.domains;
  if (!domains) return "";
  const bits: string[] = [];
  const hydration = domains.hydration;
  if (hydration?.waterMl != null) {
    const cups = Math.round(hydration.waterMl / WATER_CUP_ML);
    bits.push(`água ${hydration.waterMl} ml (~${cups} copos)`);
  }
  const nutrition = domains.nutrition;
  if (nutrition?.meals?.length) bits.push(`refeições: ${nutrition.meals.join(", ")}`);
  if (nutrition?.foods?.length) bits.push(`alimentos: ${nutrition.foods.join(", ")}`);
  const urine = domains.urine;
  if (urine?.urineColor) bits.push(`urina ${labelFor(URINE_COLORS, urine.urineColor).toLowerCase()}`);
  const stool = domains.stool;
  if (stool?.bristolType != null) {
    const label = BRISTOL_TYPES.find((b) => b.type === stool.bristolType)?.label;
    bits.push(`fezes Bristol ${stool.bristolType}${label ? ` (${label.split("·")[1]?.trim() ?? ""})` : ""}`);
  }
  if (stool?.stoolColor) bits.push(`cor ${labelFor(STOOL_COLORS, stool.stoolColor).toLowerCase()}`);
  const sleep = domains.sleep;
  if (sleep?.sleepMinutes != null) {
    const h = Math.floor(sleep.sleepMinutes / 60);
    const m = sleep.sleepMinutes % 60;
    bits.push(`sono ${m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`}`);
  }
  if (sleep?.sleepQuality != null) {
    const label = SLEEP_QUALITY.find((q) => q.value === sleep.sleepQuality)?.label;
    if (label) bits.push(`qualidade do sono ${label.toLowerCase()}`);
  }
  const pain = domains.pain;
  if (pain?.painScore != null) bits.push(`dor ${pain.painScore}/10`);
  if (pain?.painSite) bits.push(`local: ${pain.painSite}`);
  const meds = domains.medication;
  if (meds?.medications?.length) bits.push(`medicações: ${meds.medications.join(", ")}`);
  const mood = domains.mood;
  if (mood?.note) bits.push(`humor: ${mood.note}`);
  return bits.join(" · ");
}

/**
 * Monta o `body` final. Se não houver nada estruturado, devolve o texto puro
 * (retrocompatível com todo registro existente).
 *
 * `withMarker` controla a linha textual legada. A partir da migração de
 * `domains`, o padrão é NÃO gravar o marcador — a medida vai na coluna. Mantemos
 * a opção para importadores/scripts que só têm `body`.
 */
export function composeJournalBody(params: {
  text?: string;
  transcript?: string;
  domains?: JournalDomainPayload;
  /** Padrão `false`: a medida é gravada na coluna, não no texto. */
  withMarker?: boolean;
}): { body: string; source: "text" | "audio" | "mixed" } {
  const text = sanitizeText(params.text ?? "").trim();
  const transcript = sanitizeText(params.transcript ?? "").trim();
  const declared = params.withMarker ? formatDeclaredMeasures(params.domains) : "";

  const hasText = text.length >= 1;
  const hasTranscript = transcript.length >= 4;
  const parts: string[] = [];
  if (hasText) parts.push(text);
  if (hasTranscript && transcript !== text) parts.push(transcript);
  if (declared) parts.push(`${JOURNAL_DECLARED_MARKER} ${declared}`);

  const source: "text" | "audio" | "mixed" = hasText && hasTranscript
    ? "mixed"
    : hasTranscript
      ? "audio"
      : "text";

  return { body: parts.join("\n\n"), source };
}

/** Reidrata as medidas a partir da linha declarada (leitura de histórico). */
export function parseDeclaredMeasuresFromBody(rawBody: string): JournalDomainPayload | undefined {
  const body = rawBody ?? "";
  const index = body.indexOf(JOURNAL_DECLARED_MARKER);
  if (index < 0) return undefined;
  const line = body.slice(index + JOURNAL_DECLARED_MARKER.length).split("\n")[0] ?? "";
  if (!line.trim()) return undefined;

  const domains: NonNullable<JournalDomainPayload["domains"]> = {};

  const water = /água\s+(\d{1,4})\s*ml/i.exec(line);
  if (water) {
    domains.hydration = { waterMl: Number(water[1]) };
  }
  const meals = /refei(?:c|ç)(?:o|õ)es:\s*([^·]+)/i.exec(line);
  if (meals) {
    domains.nutrition = {
      meals: meals[1]!
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean)
        .slice(0, 8),
    };
  }
  const foods = /alimentos:\s*([^·]+)/i.exec(line);
  if (foods) {
    domains.nutrition = {
      ...(domains.nutrition ?? {}),
      foods: foods[1]!
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean)
        .slice(0, 20),
    };
  }
  const urine = /urina\s+([^·]+)/i.exec(line);
  if (urine) {
    const label = urine[1]!.trim().toLowerCase();
    const match = URINE_COLORS.find((c) => label.includes(c.label.toLowerCase()));
    if (match) domains.urine = { urineColor: match.id };
  }
  const bristol = /Bristol\s*([1-7])/i.exec(line);
  if (bristol) domains.stool = { bristolType: Number(bristol[1]) };
  const stoolColor = /cor\s+([^·]+)/i.exec(line);
  if (stoolColor) {
    const label = stoolColor[1]!.trim().toLowerCase();
    const match = STOOL_COLORS.find((c) => label.includes(c.label.toLowerCase()));
    if (match) domains.stool = { ...(domains.stool ?? {}), stoolColor: match.id };
  }
  const sleep = /sono\s+(\d{1,2})h(?:(\d{2}))?/i.exec(line);
  if (sleep) {
    domains.sleep = {
      sleepMinutes: Number(sleep[1]) * 60 + (sleep[2] ? Number(sleep[2]) : 0),
    };
  }
  const quality = /qualidade do sono\s+([a-zà-ú]+)/i.exec(line);
  if (quality) {
    const label = quality[1]!.trim().toLowerCase();
    const match = SLEEP_QUALITY.find((q) => q.label.toLowerCase().startsWith(label.slice(0, 4)));
    if (match) domains.sleep = { ...(domains.sleep ?? {}), sleepQuality: match.value };
  }
  const pain = /dor\s+(\d{1,2})\/10/i.exec(line);
  if (pain) domains.pain = { painScore: Number(pain[1]) };

  return Object.keys(domains).length > 0 ? { domains, source: "form" } : undefined;
}

/**
 * Para a UI e para o prompt: o texto "de leitura" (sem a linha técnica) e o
 * resumo legível das medidas.
 */
export function splitJournalBody(rawBody: string): {
  text: string;
  declared: string | null;
  domains: JournalDomainPayload | undefined;
} {
  const body = rawBody ?? "";
  const index = body.indexOf(JOURNAL_DECLARED_MARKER);
  if (index < 0) {
    return { text: body, declared: null, domains: undefined };
  }
  return {
    text: body.slice(0, index).trim(),
    declared: body.slice(index + JOURNAL_DECLARED_MARKER.length).trim(),
    domains: parseDeclaredMeasuresFromBody(body),
  };
}

/** Domínios efetivos de uma entrada (declarado vence heurística). */
export function journalEntryDomains(rawBody: string): { declared: JournalDomain[]; summary: ReturnType<typeof extractJournalDomains> } {
  const { text, domains } = splitJournalBody(rawBody);
  const summary = extractJournalDomains(text || rawBody, domains);
  const declared = (Object.keys(domains?.domains ?? {}) as JournalDomain[]).filter(
    (domain): domain is JournalDomain => Boolean(domain),
  );
  return { declared, summary };
}

// ── Coluna `domains Json?` (schema migrado) ──────────────────────────────────

/**
 * Normaliza o JSON da coluna. Aceita `null`, o objeto cru vindo do Prisma e o
 * payload já tipado. Devolve `undefined` quando não há medida alguma.
 *
 * Deliberadamente tolerante: um JSON gravado por versão anterior do schema não
 * pode quebrar a leitura de todo o histórico.
 */
export function parseStoredJournalDomains(
  raw: unknown,
): JournalDomainPayload | undefined {
  if (raw == null) return undefined;
  const parsed = journalDomainPayloadSchema.safeParse(raw);
  if (!parsed.success) return undefined;
  const domains = parsed.data.domains;
  if (!domains || Object.keys(domains).length === 0) return undefined;
  return parsed.data;
}

/**
 * Domínios de uma entrada com **precedência explícita**: coluna > marcador
 * legado. A coluna só perde quando é `null` (registro anterior à migração).
 */
export function resolveJournalDomains(
  entry: { body: string; domains?: unknown },
): JournalDomainPayload | undefined {
  const stored = parseStoredJournalDomains(entry.domains);
  if (stored) return stored;
  return parseDeclaredMeasuresFromBody(entry.body ?? "");
}

/** Texto de leitura de uma entrada, sem depender de onde a medida mora. */
export function journalBodyForDisplay(entry: {
  body: string;
  domains?: unknown;
}): {
  text: string;
  declared: string | null;
  domains: JournalDomainPayload | undefined;
} {
  const resolved = resolveJournalDomains(entry);
  const split = splitJournalBody(entry.body ?? "");
  const declared = formatDeclaredMeasures(resolved) || split.declared;
  return {
    // `split.text` nunca contém o marcador (foi cortado acima).
    text: split.text,
    declared: declared
      ? declared.replace(JOURNAL_DECLARED_MARKER, "").trim() || null
      : null,
    domains: resolved,
  };
}

export type JournalDomainBackfillResult = {
  scanned: number;
  filled: number;
  alreadySet: number;
  unparsable: number;
};

/**
 * Backfill idempotente do marcador legado → coluna.
 *
 * Roda em lotes por `id` (cursor), **nunca sobrescreve** quem já tem `domains`
 * (a coluna manda) e não toca no `body`. Reexecutar é seguro.
 *
 * Delegates injetados para poder ser testado sem banco.
 */
export async function backfillJournalDomains(
  deps: {
    findBatch: (cursor: string | null) => Promise<
      Array<{ id: string; body: string; domains: unknown }>
    >;
    updateOne: (id: string, domains: JournalDomainPayload) => Promise<void>;
  },
  options: { batchSize?: number; maxBatches?: number } = {},
): Promise<JournalDomainBackfillResult> {
  const batchSize = options.batchSize ?? 200;
  const maxBatches = options.maxBatches ?? 500;
  const result: JournalDomainBackfillResult = {
    scanned: 0,
    filled: 0,
    alreadySet: 0,
    unparsable: 0,
  };
  let cursor: string | null = null;
  for (let batch = 0; batch < maxBatches; batch += 1) {
    const rows = await deps.findBatch(cursor);
    if (rows.length === 0) break;
    for (const row of rows) {
      result.scanned += 1;
      cursor = row.id;
      if (row.domains != null) {
        result.alreadySet += 1;
        continue;
      }
      const payload = parseDeclaredMeasuresFromBody(row.body ?? "");
      if (!payload) {
        result.unparsable += 1;
        continue;
      }
      await deps.updateOne(row.id, payload);
      result.filled += 1;
    }
    if (rows.length < batchSize) break;
  }
  return result;
}
