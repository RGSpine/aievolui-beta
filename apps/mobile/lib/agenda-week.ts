export function startOfWeekMonday(d: Date): Date {
  const x = new Date(d);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function toIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatWeekRangeLabel(weekStart: Date): string {
  const weekEnd = addDays(weekStart, 6);
  const fmt = (d: Date) =>
    d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
  return `${fmt(weekStart)} – ${fmt(weekEnd)}`;
}

export function formatTimeRange(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  const t1 = s.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const t2 = e.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${t1}–${t2}`;
}

export function parseTimeOnDate(isoDate: string, hhmm: string): Date | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  const d = new Date(`${isoDate}T00:00:00`);
  d.setHours(h, min, 0, 0);
  return d;
}

export function suggestedSlotsFromError(
  e: unknown,
): Array<{ startAt: string; endAt: string; label: string }> {
  if (!e || typeof e !== "object" || !("details" in e)) return [];
  const details = (e as { details?: { suggestedSlots?: unknown } }).details;
  if (!details || !Array.isArray(details.suggestedSlots)) return [];
  return details.suggestedSlots as Array<{ startAt: string; endAt: string; label: string }>;
}
