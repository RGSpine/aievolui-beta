export type HealthJournalSource = "text" | "audio" | "mixed";

export type HealthJournalEntryView = {
  id: string;
  body: string;
  source: HealthJournalSource;
  createdAt: string;
  profileName: string | null;
  /**
   * Medidas declaradas por domínio (`JournalDomainPayload`). Presente apenas em
   * relatos gravados após a migração `20261118190000`. `unknown` de propósito:
   * este módulo é importado por componentes cliente — a validação/normalização
   * fica em `journal-structured.ts` (`resolveJournalDomains`).
   */
  domains?: unknown;
};

export function journalSourceLabel(source: HealthJournalSource): string {
  if (source === "audio") return "Áudio";
  if (source === "mixed") return "Texto e áudio";
  return "Texto";
}
