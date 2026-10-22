"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Minus, Plus, Watch } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { saveDailyHealthCheck } from "@/app/actions/b2c-health";
import type { DailyHealthCheckView } from "@/lib/b2c/daily-health-display";
import {
  ACTIVITY_PRESETS,
  BRISTOL_TYPES,
  SLEEP_QUALITY,
  STOOL_COLORS,
  URINE_COLORS,
  WATER_CUP_ML,
  formatDailyHealthLine,
} from "@/lib/b2c/daily-health-display";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Draft = {
  waterCups: number | null;
  sleepHours: number | null;
  sleepQuality: number | null;
  urineColor: string | null;
  bristolType: number | null;
  stoolColor: string | null;
  activityMinutes: number | null;
};

function draftFromCheck(check: DailyHealthCheckView | null): Draft {
  return {
    waterCups:
      check?.waterMl != null ? Math.round(check.waterMl / WATER_CUP_ML) : null,
    sleepHours:
      check?.sleepMinutes != null ? check.sleepMinutes / 60 : null,
    sleepQuality: check?.sleepQuality ?? null,
    urineColor: check?.urineColor ?? null,
    bristolType: check?.bristolType ?? null,
    stoolColor: check?.stoolColor ?? null,
    activityMinutes: check?.activityMinutes ?? null,
  };
}

function Choice({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "min-h-[2.5rem] rounded-full border px-3 text-left text-sm transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected
          ? "border-primary bg-primary/10 font-medium text-primary"
          : "border-border bg-background text-foreground hover:bg-muted/60",
      )}
    >
      {children}
    </button>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {hint ? (
          <p className="text-xs text-muted-foreground">{hint}</p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function DailyHealthCheckPanel({
  healthProfileId,
  todayCheck,
  recentDailyChecks,
}: {
  healthProfileId: string;
  todayCheck: DailyHealthCheckView | null;
  recentDailyChecks: DailyHealthCheckView[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState<Draft>(() => draftFromCheck(todayCheck));

  const earlier = recentDailyChecks.filter((item) => item.day !== todayCheck?.day);

  function toggle<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({
      ...current,
      [key]: current[key] === value ? null : value,
    }));
  }

  function save() {
    startTransition(async () => {
      const result = await saveDailyHealthCheck({
        healthProfileId,
        waterMl:
          draft.waterCups == null ? null : draft.waterCups * WATER_CUP_ML,
        sleepMinutes:
          draft.sleepHours == null ? null : Math.round(draft.sleepHours * 60),
        sleepQuality: draft.sleepQuality,
        urineColor: draft.urineColor as
          | "pale"
          | "yellow"
          | "dark"
          | "amber"
          | null,
        bristolType: draft.bristolType,
        stoolColor: draft.stoolColor as
          | "brown"
          | "yellow"
          | "green"
          | "pale"
          | "black"
          | "red"
          | null,
        activityMinutes: draft.activityMinutes,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Dia registrado no seu mapa.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <Field label="Água" hint="Cada copo conta cerca de 250 ml.">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="min-h-[2.75rem] min-w-[2.75rem]"
            aria-label="Menos um copo"
            onClick={() =>
              setDraft((current) => ({
                ...current,
                waterCups:
                  current.waterCups == null
                    ? null
                    : Math.max(0, current.waterCups - 1),
              }))
            }
          >
            <Minus className="h-4 w-4" aria-hidden />
          </Button>
          <span className="min-w-[7rem] text-center text-sm font-medium text-foreground">
            {draft.waterCups == null
              ? "Não informado"
              : `${draft.waterCups} copo${draft.waterCups === 1 ? "" : "s"}`}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="min-h-[2.75rem] min-w-[2.75rem]"
            aria-label="Mais um copo"
            onClick={() =>
              setDraft((current) => ({
                ...current,
                waterCups: Math.min(16, (current.waterCups ?? 0) + 1),
              }))
            }
          >
            <Plus className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </Field>

      <Field label="Horas de sono">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="min-h-[2.75rem] min-w-[2.75rem]"
            aria-label="Menos meia hora de sono"
            onClick={() =>
              setDraft((current) => ({
                ...current,
                sleepHours:
                  current.sleepHours == null
                    ? null
                    : Math.max(0, Math.round((current.sleepHours - 0.5) * 2) / 2),
              }))
            }
          >
            <Minus className="h-4 w-4" aria-hidden />
          </Button>
          <span className="min-w-[7rem] text-center text-sm font-medium text-foreground">
            {draft.sleepHours == null
              ? "Não informado"
              : `${draft.sleepHours} h`}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="min-h-[2.75rem] min-w-[2.75rem]"
            aria-label="Mais meia hora de sono"
            onClick={() =>
              setDraft((current) => ({
                ...current,
                sleepHours: Math.min(
                  16,
                  Math.round(((current.sleepHours ?? 0) + 0.5) * 2) / 2,
                ),
              }))
            }
          >
            <Plus className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      </Field>

      <Field label="Qualidade do sono">
        {SLEEP_QUALITY.map((item) => (
          <Choice
            key={item.value}
            selected={draft.sleepQuality === item.value}
            onClick={() => toggle("sleepQuality", item.value)}
          >
            {item.label}
          </Choice>
        ))}
      </Field>

      <Field label="Cor da urina">
        {URINE_COLORS.map((item) => (
          <Choice
            key={item.id}
            selected={draft.urineColor === item.id}
            onClick={() => toggle("urineColor", item.id)}
          >
            {item.label}
          </Choice>
        ))}
      </Field>

      <Field
        label="Fezes — escala de Bristol"
        hint="Tipo 3 e 4 costumam ser o padrão mais confortável."
      >
        {BRISTOL_TYPES.map((item) => (
          <Choice
            key={item.type}
            selected={draft.bristolType === item.type}
            onClick={() => toggle("bristolType", item.type)}
          >
            {item.label}
          </Choice>
        ))}
      </Field>

      <Field label="Cor das fezes">
        {STOOL_COLORS.map((item) => (
          <Choice
            key={item.id}
            selected={draft.stoolColor === item.id}
            onClick={() => toggle("stoolColor", item.id)}
          >
            {item.label}
          </Choice>
        ))}
      </Field>

      <Field label="Atividade física hoje" hint="Minutos em movimento, caminhada ou treino.">
        {ACTIVITY_PRESETS.map((minutes) => (
          <Choice
            key={minutes}
            selected={draft.activityMinutes === minutes}
            onClick={() => toggle("activityMinutes", minutes)}
          >
            {minutes === 0 ? "Nenhuma" : `${minutes} min`}
          </Choice>
        ))}
      </Field>

      <div className="flex items-start gap-3 rounded-xl border border-dashed border-border bg-muted/30 px-3 py-3">
        <Watch className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0 text-sm text-muted-foreground">
          <p>
            Relógio e apps de saúde são opcionais. Eles complementam este dia
            com passos, sono e minutos ativos — sem substituir o que você marca
            aqui.
          </p>
          {todayCheck?.wearableSyncedAt ? (
            <p className="mt-1 text-foreground">
              Último envio do{" "}
              {todayCheck.wearableSource === "apple_health"
                ? "app Saúde"
                : todayCheck.wearableSource === "health_connect"
                  ? "Health Connect"
                  : todayCheck.wearableSource === "garmin"
                    ? "Garmin"
                    : "relógio"}
              {todayCheck.wearableSteps != null
                ? ` · ${todayCheck.wearableSteps} passos`
                : ""}
              {todayCheck.wearableSleepMinutes != null
                ? ` · ${Math.round((todayCheck.wearableSleepMinutes / 60) * 10) / 10} h de sono`
                : ""}
              {todayCheck.wearableActiveMinutes != null
                ? ` · ${todayCheck.wearableActiveMinutes} min ativos`
                : ""}
            </p>
          ) : null}
        </div>
      </div>

      <Button
        type="button"
        className="min-h-[2.75rem] w-full sm:w-auto"
        disabled={pending}
        onClick={save}
      >
        {pending ? "Salvando…" : "Salvar o dia"}
      </Button>

      {earlier.length > 0 ? (
        <div className="space-y-2 border-t border-border pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Dias anteriores
          </p>
          <ul className="space-y-1.5">
            {earlier.map((item) => (
              <li key={item.day} className="text-sm text-muted-foreground">
                {formatDailyHealthLine(item)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
