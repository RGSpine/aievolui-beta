/**
 * Nome e download do PDF da evolução clínica.
 *
 * Regra fixa do arquivo: `evolucao-<nome do paciente>-<AAAA-MM-DD>.pdf`
 * (a data é a da evolução, não a do download).
 */

/** Remove acentos e caracteres inválidos para nome de ficheiro em qualquer SO/mobile. */
export function evolutionFileSlug(value: string): string {
  const withoutAccents = value.normalize("NFD").replace(/\p{M}+/gu, "");
  const safe = withoutAccents.replace(/[^\p{Letter}\p{Number}]+/gu, "-");
  return safe.replace(/^-+|-+$/g, "").replace(/-{2,}/g, "-").slice(0, 80).replace(/-+$/g, "").toLowerCase();
}

/** Data local (timezone do utilizador) no formato AAAA-MM-DD. */
export function evolutionDateForFileName(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * `evolucao-<paciente>-<AAAA-MM-DD>.pdf`
 * Ex.: `evolucao-maria-silva-souza-2026-10-29.pdf`
 */
export function buildEvolutionPdfFileName(patientName: string | null | undefined, date: Date): string {
  const nameSlug = evolutionFileSlug(patientName ?? "") || "paciente";
  return `evolucao-${nameSlug}-${evolutionDateForFileName(date)}.pdf`;
}

export type EvolutionPdfFileNameInput =
  | { patientName?: string | null; date: Date | string }
  | { fileNameFallback: string; date: Date | string };

/** Aceita data (Date/ISO) ou um nome antigo como fallback caso a data não seja conhecida. */
export function resolveEvolutionPdfFileName(input: EvolutionPdfFileNameInput): string {
  const raw = input.date instanceof Date ? input.date : new Date(input.date);
  if (Number.isNaN(raw.getTime())) {
    if ("fileNameFallback" in input) return input.fileNameFallback;
    return "evolucao-paciente.pdf";
  }
  if ("fileNameFallback" in input) {
    const nameSlug = evolutionFileSlug(input.fileNameFallback.replace(/\.pdf$/i, "")) || "paciente";
    return `evolucao-${nameSlug}-${evolutionDateForFileName(raw)}.pdf`;
  }
  return buildEvolutionPdfFileName(input.patientName, raw);
}

/**
 * Pedido *síncrono* de descarga — precisa rodar dentro do handler do clique
 * (gesto do utilizador), senão iOS/Safari bloqueia.
 * A resposta é um blob vazio; é o `Content-Disposition` que define o nome.
 */
export function triggerEvolutionPdfDownload(downloadUrl: string): void {
  if (typeof document === "undefined") return;
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = "";
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
