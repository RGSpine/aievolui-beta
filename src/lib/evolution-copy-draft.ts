import { sanitizeText } from "@/lib/sanitize";

export type EvolutionCopyDraft = {
  evolutionId: string;
  dateLabel: string;
  preview: string;
  content: string;
};

const PREVIEW_MAX = 220;

export function buildEvolutionCopyPreview(content: string): string {
  const clean = sanitizeText(content).replace(/\s+/g, " ").trim();
  if (clean.length <= PREVIEW_MAX) return clean;
  return `${clean.slice(0, PREVIEW_MAX - 1)}…`;
}

export function formatEvolutionCopyDateLabel(date: Date): string {
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function evolutionRowToCopyDraft(row: {
  id: string;
  date: Date;
  content: string | null;
}): EvolutionCopyDraft | null {
  const content = sanitizeText(row.content ?? "").trim();
  if (!content) return null;
  return {
    evolutionId: row.id,
    dateLabel: formatEvolutionCopyDateLabel(row.date),
    preview: buildEvolutionCopyPreview(content),
    content,
  };
}
