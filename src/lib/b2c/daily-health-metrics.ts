/** Métricas numéricas derivadas do check-in diário — sem juízo clínico, só aritmética. */
import {
  formatDailyHealthLine,
  SLEEP_QUALITY,
  WATER_CUP_ML,
  type DailyHealthCheckView,
} from "@/lib/b2c/daily-health-display";

/** Meta hídrica padrão usada quando o perfil não informa outra. */
export const DEFAULT_WATER_TARGET_ML = 2000;

/** Janela de referência das tendências (dias). */
export const DAILY_TREND_WINDOW_DAYS = 7;

export type DailyHealthMetrics = {
  daysRecorded: number;
  waterAvgMl: number | null;
  waterTargetMl: number;
  /** % média da meta (0–200+, null sem dados). */
  waterAdherencePct: number | null;
  daysBelowHalfWater: number;
  sleepAvgMinutes: number | null;
  sleepAvgQuality: number | null;
  /** Noites < 6 h na janela. */
  shortSleepNights: number;
  bristolAvg: number | null;
  /** Bristol 1–2 (constipação) e 6–7 (amolecido) — contagem, não diagnóstico. */
  bristolConstipatedDays: number;
  bristolLooseDays: number;
  /** Cores de urina que sugerem baixa ingestão hídrica (dark/amber). */
  darkUrineDays: number;
  stoolColorsFlagged: string[];
  activityAvgMinutes: number | null;
  wearableStepsAvg: number | null;
};

const FLAGGED_STOOL_COLORS = new Set(["black", "red", "pale"]);

function avg(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function round(value: number | null, digits = 0): number | null {
  if (value == null) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function computeDailyHealthMetrics(
  rows: DailyHealthCheckView[],
  options?: { waterTargetMl?: number },
): DailyHealthMetrics {
  const window = rows.slice(0, DAILY_TREND_WINDOW_DAYS);
  const waterTargetMl = options?.waterTargetMl ?? DEFAULT_WATER_TARGET_ML;

  const waters = window
    .map((r) => r.waterMl)
    .filter((v): v is number => typeof v === "number" && v >= 0);
  const sleeps = window
    .map((r) => r.sleepMinutes)
    .filter((v): v is number => typeof v === "number" && v > 0);
  const qualities = window
    .map((r) => r.sleepQuality)
    .filter((v): v is number => typeof v === "number" && v >= 1 && v <= 5);
  const bristol = window
    .map((r) => r.bristolType)
    .filter((v): v is number => typeof v === "number" && v >= 1 && v <= 7);
  const activities = window
    .map((r) => r.activityMinutes)
    .filter((v): v is number => typeof v === "number" && v >= 0);
  const steps = window
    .map((r) => r.wearableSteps)
    .filter((v): v is number => typeof v === "number" && v > 0);

  const waterAvgMl = avg(waters);
  return {
    daysRecorded: window.length,
    waterAvgMl: round(waterAvgMl),
    waterTargetMl,
    waterAdherencePct:
      waterAvgMl == null ? null : round((waterAvgMl / waterTargetMl) * 100),
    daysBelowHalfWater: waters.filter((v) => v < waterTargetMl / 2).length,
    sleepAvgMinutes: round(avg(sleeps)),
    sleepAvgQuality: round(avg(qualities), 1),
    shortSleepNights: sleeps.filter((v) => v < 6 * 60).length,
    bristolAvg: round(avg(bristol), 1),
    bristolConstipatedDays: bristol.filter((v) => v <= 2).length,
    bristolLooseDays: bristol.filter((v) => v >= 6).length,
    darkUrineDays: window.filter(
      (r) => r.urineColor === "dark" || r.urineColor === "amber",
    ).length,
    stoolColorsFlagged: [
      ...new Set(
        window
          .map((r) => r.stoolColor)
          .filter((c): c is string => Boolean(c) && FLAGGED_STOOL_COLORS.has(c!)),
      ),
    ],
    activityAvgMinutes: round(avg(activities)),
    wearableStepsAvg: round(avg(steps)),
  };
}

function cups(ml: number): string {
  return `${Math.round(ml / WATER_CUP_ML)} copos`;
}

function fmtMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

/**
 * Bloco T6 no formato que o prompt espera: resumo aritmético + linhas cruas.
 * Deixa explícito o que é CONTAGEM (não diagnóstico) para o modelo não
 * transformar "3 dias com urina escura" em desidratação.
 */
export function formatDailyHealthTierBlock(
  rows: DailyHealthCheckView[],
  options?: { waterTargetMl?: number },
): string {
  if (rows.length === 0) {
    return "(Sem check-in diário. Água, sono, urina, fezes e atividade são opcionais — ausência não é falha.)";
  }
  const m = computeDailyHealthMetrics(rows, options);
  const quality =
    m.sleepAvgQuality != null
      ? SLEEP_QUALITY.find((q) => Math.round(q.value) === Math.round(m.sleepAvgQuality!))
          ?.label
      : null;

  const summary: string[] = [`Janela: ${m.daysRecorded} dia(s) com check-in.`];
  if (m.waterAvgMl != null) {
    summary.push(
      `Água: média ${cups(m.waterAvgMl)}/dia (${m.waterAvgMl} ml), meta ${cups(m.waterTargetMl)} → ${m.waterAdherencePct}% da meta; ${m.daysBelowHalfWater} dia(s) abaixo de metade da meta.`,
    );
  }
  if (m.sleepAvgMinutes != null) {
    summary.push(
      `Sono: média ${fmtMinutes(m.sleepAvgMinutes)}${quality ? ` (qualidade média ${quality.toLowerCase()})` : ""}; ${m.shortSleepNights} noite(s) < 6h.`,
    );
  }
  if (m.bristolAvg != null) {
    summary.push(
      `Fezes: Bristol médio ${m.bristolAvg}; ${m.bristolConstipatedDays} dia(s) 1–2 (endurecido), ${m.bristolLooseDays} dia(s) 6–7 (amolecido).`,
    );
  }
  if (m.darkUrineDays > 0) {
    summary.push(`Urina escura/âmbar em ${m.darkUrineDays} dia(s).`);
  }
  if (m.stoolColorsFlagged.length > 0) {
    summary.push(`Cores de fezes a assinalar (relatadas): ${m.stoolColorsFlagged.join(", ")}.`);
  }
  if (m.activityAvgMinutes != null) {
    summary.push(`Atividade: média ${m.activityAvgMinutes} min/dia.`);
  }
  if (m.wearableStepsAvg != null) {
    summary.push(`Relógio: média ${m.wearableStepsAvg} passos/dia.`);
  }
  summary.push(
    "Nota: contagens e médias são aritmética sobre dados auto-declarados — não são diagnóstico.",
  );

  return [
    summary.join("\n"),
    "",
    "Linhas cruas (mais recente primeiro):",
    rows.map((row) => `- ${formatDailyHealthLine(row)}`).join("\n"),
  ].join("\n");
}
