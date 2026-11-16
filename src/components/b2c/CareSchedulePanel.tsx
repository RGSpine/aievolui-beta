"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Baby,
  CalendarDays,
  CheckCircle2,
  Circle,
  RefreshCw,
  SkipForward,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import {
  updateCareScheduleItemStatus,
  syncCareScheduleForActiveProfile,
} from "@/app/actions/care-schedule";
import {
  CARE_SCHEDULE_KIND_LABELS,
  type CareScheduleItemView,
} from "@/lib/b2c/care-schedule";
import { cn } from "@/lib/utils";

type Filter = "upcoming" | "overdue" | "done" | "all";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "upcoming", label: "Próximos" },
  { id: "overdue", label: "Vencidos" },
  { id: "done", label: "Concluídos" },
  { id: "all", label: "Todos" },
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(iso: string | null): string {
  if (!iso) return "Sem data";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function CareSchedulePanel({
  healthProfileId,
  items,
  enabled,
  profileName,
}: {
  healthProfileId: string;
  items: CareScheduleItemView[];
  enabled: boolean;
  profileName: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filter, setFilter] = useState<Filter>("upcoming");
  const today = todayIso();

  const grouped = useMemo(() => {
    const upcoming = items.filter(
      (item) =>
        item.status === "PENDING" &&
        (item.dueAt == null || item.dueAt >= today),
    );
    const overdue = items.filter(
      (item) =>
        item.status === "PENDING" && item.dueAt != null && item.dueAt < today,
    );
    const done = items.filter((item) => item.status === "DONE");
    const all = items;
    return { upcoming, overdue, done, all } as Record<Filter, CareScheduleItemView[]>;
  }, [items, today]);

  const visible = grouped[filter];
  const next = grouped.upcoming[0] ?? null;

  function updateStatus(itemId: string, status: "PENDING" | "DONE" | "SKIPPED") {
    startTransition(async () => {
      const result = await updateCareScheduleItemStatus({
        healthProfileId,
        itemId,
        status,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      if (status === "DONE") toast.success("Marcado como feito.");
      if (status === "SKIPPED") toast.success("Item ignorado neste cronograma.");
      router.refresh();
    });
  }

  function syncNow() {
    startTransition(async () => {
      const result = await syncCareScheduleForActiveProfile({ healthProfileId });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Cronograma atualizado.");
      router.refresh();
    });
  }

  if (!enabled) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/30 px-4 py-5 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">
          Cronograma automático indisponível
        </p>
        <p className="mt-1 leading-relaxed">
          Informe a data de nascimento ou o ciclo de vida (gestação, pós-parto,
          infância) em <span className="font-medium">Perfil</span> para gerar
          vacinas, marcos e consultas previstas.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {next ? (
        <div className="rounded-xl border border-primary/25 bg-primary/8 px-4 py-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Próximo item
          </p>
          <p className="mt-1 text-sm font-semibold text-foreground">
            {next.title}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {CARE_SCHEDULE_KIND_LABELS[next.kind]} ·{" "}
            {formatDate(next.dueAt)}
            {next.description ? ` · ${next.description}` : ""}
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-1.5">
        {FILTERS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setFilter(option.id)}
            className={cn(
              "min-h-[2rem] rounded-full px-3 text-xs font-medium transition-colors",
              filter === option.id
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-muted/70",
            )}
          >
            {option.label}
            <span className="ml-1 opacity-70">{grouped[option.id].length}</span>
          </button>
        ))}
        <button
          type="button"
          disabled={pending}
          onClick={syncNow}
          className="ml-auto inline-flex min-h-[2rem] items-center gap-1.5 rounded-full px-3 text-xs font-medium text-primary hover:bg-primary/10 disabled:opacity-60"
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", pending && "animate-spin")}
            aria-hidden
          />
          Atualizar
        </button>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-xl border border-border bg-background px-3 py-4 text-sm text-muted-foreground">
          Nada aqui para {profileName}. Quando houver novos itens, eles aparecem
          automaticamente.
        </p>
      ) : (
        <ul className="space-y-2">
          {visible.map((item) => {
            const isOverdue =
              item.status === "PENDING" &&
              item.dueAt != null &&
              item.dueAt < today;
            return (
              <li
                key={item.id}
                className={cn(
                  "rounded-xl border px-3 py-2.5",
                  item.status === "DONE"
                    ? "border-border bg-muted/40 text-muted-foreground"
                    : isOverdue
                      ? "border-amber-500/40 bg-amber-500/5"
                      : "border-border bg-background",
                )}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    disabled={pending}
                    aria-label={
                      item.status === "DONE"
                        ? "Desmarcar como feito"
                        : "Marcar como feito"
                    }
                    onClick={() =>
                      updateStatus(
                        item.id,
                        item.status === "DONE" ? "PENDING" : "DONE",
                      )
                    }
                    className="mt-0.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {item.status === "DONE" ? (
                      <CheckCircle2 className="h-5 w-5 text-success" />
                    ) : (
                      <Circle className="h-5 w-5 text-muted-foreground" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        "text-sm font-medium text-foreground",
                        item.status === "DONE" && "line-through",
                      )}
                    >
                      {item.title}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        {item.kind === "VACCINE" ? (
                          <Baby className="h-3 w-3" aria-hidden />
                        ) : (
                          <CalendarDays className="h-3 w-3" aria-hidden />
                        )}
                        {CARE_SCHEDULE_KIND_LABELS[item.kind]}
                      </span>
                      <span aria-hidden>·</span>
                      <span>{formatDate(item.dueAt)}</span>
                      {item.windowEnd ? (
                        <>
                          <span aria-hidden>·</span>
                          <span>até {formatDate(item.windowEnd)}</span>
                        </>
                      ) : null}
                      {isOverdue ? (
                        <span className="font-medium text-amber-600">
                          vencido
                        </span>
                      ) : null}
                    </p>
                    {item.description ? (
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {item.description}
                      </p>
                    ) : null}
                  </div>
                  {item.status !== "DONE" ? (
                    <button
                      type="button"
                      disabled={pending}
                      aria-label="Ignorar item"
                      title="Ignorar (não se aplica ao meu caso)"
                      onClick={() => updateStatus(item.id, "SKIPPED")}
                      className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <SkipForward className="h-4 w-4" aria-hidden />
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Cronograma de referência educativa (PNI, marcos de desenvolvimento e
        linha pré-natal). A caderneta de vacinação e a orientação do profissional
        de saúde prevalecem em caso de divergência.
      </p>
    </div>
  );
}
