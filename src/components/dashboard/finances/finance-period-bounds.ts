/** Converte fim exclusivo UTC do relatório em data inclusiva para filtros fiscais. */
export function inclusiveEndFromExclusiveUtc(endIso: string): Date {
  const endExclusive = new Date(endIso);
  return new Date(endExclusive.getTime() - 1);
}

export function toDateInputLocal(v: Date): string {
  const y = v.getFullYear();
  const m = String(v.getMonth() + 1).padStart(2, "0");
  const d = String(v.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
