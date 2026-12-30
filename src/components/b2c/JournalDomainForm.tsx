"use client";

/**
 * Domínios do relato — medidas rápidas que o texto livre não captura com
 * precisão. Tudo opcional: o paciente pode simplesmente escrever ou falar.
 * Nenhum campo é obrigatório e nada aqui é interpretado clinicamente.
 */
import { useState } from "react";
import { Droplets, Moon, Utensils } from "lucide-react";
import {
  BRISTOL_TYPES,
  MAX_WATER_CUPS,
  SLEEP_QUALITY,
  STOOL_COLORS,
  URINE_COLORS,
  WATER_CUP_ML,
} from "@/lib/b2c/daily-health-display";
import type { JournalDomainPayload } from "@/lib/b2c/schemas";
import { cn } from "@/lib/utils";

type DomainValue = NonNullable<JournalDomainPayload["domains"]>[keyof NonNullable<
  JournalDomainPayload["domains"]
>];

export type JournalDomainDraft = NonNullable<JournalDomainPayload["domains"]>;

const MEALS = ["Café da manhã", "Almoço", "Lanche", "Jantar", "Ceia"];

function patch(
  draft: JournalDomainDraft,
  key: keyof JournalDomainDraft,
  value: DomainValue | undefined,
): JournalDomainDraft {
  const next = { ...draft };
  if (!value) {
    delete next[key];
    return next;
  }
  next[key] = value;
  return next;
}

export function JournalDomainForm({
  value,
  onChange,
  disabled = false,
}: {
  value: JournalDomainDraft;
  onChange: (next: JournalDomainDraft) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const cups = value.hydration?.waterMl != null ? Math.round(value.hydration.waterMl / WATER_CUP_ML) : 0;

  const hasAnything =
    Object.keys(value).length > 0;

  return (
    <div className="rounded-xl border border-border bg-background/80">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-3 text-left"
      >
        <span className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Droplets className="h-4 w-4 text-primary" aria-hidden />
          Medidas do dia (opcional)
          {hasAnything ? (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
              preenchido
            </span>
          ) : null}
        </span>
        <span className="text-xs text-muted-foreground">{open ? "Fechar" : "Abrir"}</span>
      </button>

      {open ? (
        <div className="space-y-4 border-t border-border px-3 py-3">
          {/* Água */}
          <fieldset className="space-y-2" disabled={disabled}>
            <legend className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Droplets className="h-3.5 w-3.5" aria-hidden /> Água hoje
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: MAX_WATER_CUPS / 2 + 1 }, (_, index) => index * 2).map(
                (n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() =>
                      onChange(
                        patch(
                          value,
                          "hydration",
                          n === 0 ? undefined : { waterMl: n * WATER_CUP_ML },
                        ),
                      )
                    }
                    aria-pressed={cups === n}
                    className={cn(
                      "min-h-[2.5rem] rounded-lg border px-3 text-sm",
                      cups === n
                        ? "border-primary bg-primary/10 font-medium text-primary"
                        : "border-border text-foreground",
                    )}
                  >
                    {n} copos
                  </button>
                ),
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              1 copo = {WATER_CUP_ML} ml. Sem escolha = não informado (não é zero).
            </p>
          </fieldset>

          {/* Alimentação */}
          <fieldset className="space-y-2" disabled={disabled}>
            <legend className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Utensils className="h-3.5 w-3.5" aria-hidden /> Refeições de hoje
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {MEALS.map((meal) => {
                const selected = value.nutrition?.meals?.includes(meal) ?? false;
                return (
                  <button
                    key={meal}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      const current = value.nutrition?.meals ?? [];
                      const nextMeals = selected
                        ? current.filter((m) => m !== meal)
                        : [...current, meal];
                      onChange(
                        patch(
                          value,
                          "nutrition",
                          nextMeals.length > 0 ? { meals: nextMeals } : undefined,
                        ),
                      );
                    }}
                    className={cn(
                      "min-h-[2.5rem] rounded-lg border px-3 text-sm",
                      selected
                        ? "border-primary bg-primary/10 font-medium text-primary"
                        : "border-border text-foreground",
                    )}
                  >
                    {meal}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Urina */}
          <fieldset className="space-y-2" disabled={disabled}>
            <legend className="text-xs font-medium text-foreground">Cor da urina</legend>
            <div className="flex flex-wrap gap-1.5">
              {URINE_COLORS.map((color) => {
                const selected = value.urine?.urineColor === color.id;
                return (
                  <button
                    key={color.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      onChange(
                        patch(
                          value,
                          "urine",
                          selected ? undefined : { urineColor: color.id as "pale" },
                        ),
                      )
                    }
                    className={cn(
                      "min-h-[2.5rem] rounded-lg border px-3 text-sm",
                      selected
                        ? "border-primary bg-primary/10 font-medium text-primary"
                        : "border-border text-foreground",
                    )}
                  >
                    {color.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Fezes */}
          <fieldset className="space-y-2" disabled={disabled}>
            <legend className="text-xs font-medium text-foreground">Fezes (Bristol)</legend>
            <div className="flex flex-wrap gap-1.5">
              {BRISTOL_TYPES.map((type) => {
                const selected = value.stool?.bristolType === type.type;
                return (
                  <button
                    key={type.type}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      onChange(
                        patch(
                          value,
                          "stool",
                          selected
                            ? undefined
                            : {
                                ...(value.stool ?? {}),
                                bristolType: type.type,
                              },
                        ),
                      )
                    }
                    className={cn(
                      "min-h-[2.5rem] rounded-lg border px-3 text-sm",
                      selected
                        ? "border-primary bg-primary/10 font-medium text-primary"
                        : "border-border text-foreground",
                    )}
                  >
                    {type.label}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STOOL_COLORS.map((color) => {
                const selected = value.stool?.stoolColor === color.id;
                return (
                  <button
                    key={color.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      onChange(
                        patch(
                          value,
                          "stool",
                          selected
                            ? value.stool?.bristolType != null
                              ? { bristolType: value.stool.bristolType }
                              : undefined
                            : { ...(value.stool ?? {}), stoolColor: color.id as "brown" },
                        ),
                      )
                    }
                    className={cn(
                      "min-h-[2.25rem] rounded-lg border px-2.5 text-xs",
                      selected
                        ? "border-primary bg-primary/10 font-medium text-primary"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    {color.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Sono */}
          <fieldset className="space-y-2" disabled={disabled}>
            <legend className="flex items-center gap-1.5 text-xs font-medium text-foreground">
              <Moon className="h-3.5 w-3.5" aria-hidden /> Sono (horas dormidas)
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {[4, 5, 6, 7, 8, 9, 10].map((hours) => {
                const selected = value.sleep?.sleepMinutes === hours * 60;
                return (
                  <button
                    key={hours}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      onChange(
                        patch(
                          value,
                          "sleep",
                          selected
                            ? undefined
                            : { ...(value.sleep ?? {}), sleepMinutes: hours * 60 },
                        ),
                      )
                    }
                    className={cn(
                      "min-h-[2.5rem] rounded-lg border px-3 text-sm",
                      selected
                        ? "border-primary bg-primary/10 font-medium text-primary"
                        : "border-border text-foreground",
                    )}
                  >
                    {hours}h
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SLEEP_QUALITY.map((quality) => {
                const selected = value.sleep?.sleepQuality === quality.value;
                return (
                  <button
                    key={quality.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      onChange(
                        patch(
                          value,
                          "sleep",
                          selected
                            ? value.sleep?.sleepMinutes != null
                              ? { sleepMinutes: value.sleep.sleepMinutes }
                              : undefined
                            : { ...(value.sleep ?? {}), sleepQuality: quality.value },
                        ),
                      )
                    }
                    className={cn(
                      "min-h-[2.25rem] rounded-lg border px-2.5 text-xs",
                      selected
                        ? "border-primary bg-primary/10 font-medium text-primary"
                        : "border-border text-muted-foreground",
                    )}
                  >
                    {quality.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <p className="text-[11px] text-muted-foreground">
            Fica registrado junto ao relato e é lido pelo seu profissional e pelo
            assistente. Não é interpretado como diagnóstico.
          </p>
        </div>
      ) : null}
    </div>
  );
}
