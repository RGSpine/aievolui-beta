"use client";

import { useState, useTransition } from "react";
import { CalendarClock, Check, CheckCircle2, Circle, Pencil, X } from "lucide-react";
import { isTaskOverdue } from "@/lib/b2c/health-task";
import { cn } from "@/lib/utils";

const TASK_TYPE_LABEL: Record<string, string> = {
  MEDICATION: "Medicação",
  EXAM: "Exame",
  RETURN_VISIT: "Retorno",
  WATER: "Hidratação",
  OTHER: "Outro",
};

export type HealthTaskRowTask = {
  id: string;
  title: string;
  type: string;
  isCompleted: boolean;
  scheduledTime: string | null;
};

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

/** Converte ISO → valor para `<input type="datetime-local">` (hora local). */
function isoToLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Valor do `datetime-local` (hora local) → ISO; vazio = sem data. */
function localInputToIso(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

type Props = {
  task: HealthTaskRowTask;
  pending: boolean;
  onToggle: (taskId: string, isCompleted: boolean) => void;
  onEdit: (
    taskId: string,
    title: string,
    scheduledTime: string | null,
  ) => Promise<void>;
};

export function HealthTaskRow({ task, pending, onToggle, onEdit }: Props) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [scheduled, setScheduled] = useState(
    isoToLocalInput(task.scheduledTime),
  );
  const [saving, startSaving] = useTransition();

  const overdue = isTaskOverdue(task);

  function beginEdit() {
    setTitle(task.title);
    setScheduled(isoToLocalInput(task.scheduledTime));
    setEditing(true);
  }

  function save() {
    const clean = title.trim();
    if (clean.length < 2) return;
    startSaving(async () => {
      await onEdit(task.id, clean, localInputToIso(scheduled));
      setEditing(false);
    });
  }

  if (editing) {
    return (
      <li className="rounded-xl border border-border bg-background px-3 py-2.5">
        <div className="space-y-2">
          <label className="block text-xs font-medium text-muted-foreground" htmlFor={`task-title-${task.id}`}>
            Lembrete
          </label>
          <input
            id={`task-title-${task.id}`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={200}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <label className="block text-xs font-medium text-muted-foreground" htmlFor={`task-when-${task.id}`}>
            Quando (opcional)
          </label>
          <input
            id={`task-when-${task.id}`}
            type="datetime-local"
            value={scheduled}
            onChange={(event) => setScheduled(event.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={save}
              disabled={saving || pending}
              className="inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Check className="h-4 w-4" aria-hidden />
              Salvar
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={saving}
              className="inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-md border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" aria-hidden />
              Cancelar
            </button>
          </div>
        </div>
      </li>
    );
  }

  return (
    <li>
      <div
        className={cn(
          "flex min-h-[2.75rem] w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
          task.isCompleted
            ? "border-border bg-muted/40 text-muted-foreground"
            : "border-border bg-background text-foreground",
        )}
      >
        <button
          type="button"
          disabled={pending}
          onClick={() => onToggle(task.id, !task.isCompleted)}
          aria-label={
            task.isCompleted ? "Marcar lembrete como pendente" : "Marcar lembrete como feito"
          }
          className="mt-0.5 shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {task.isCompleted ? (
            <CheckCircle2 className="h-5 w-5 text-success" aria-hidden />
          ) : (
            <Circle className="h-5 w-5 text-muted-foreground" aria-hidden />
          )}
        </button>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block text-sm font-medium",
              task.isCompleted && "line-through",
            )}
          >
            {task.title}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
            <span>{TASK_TYPE_LABEL[task.type] ?? task.type}</span>
            {task.scheduledTime ? (
              <span>· {formatDateTime(task.scheduledTime)}</span>
            ) : null}
            {overdue ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-medium text-warning">
                <CalendarClock className="h-3 w-3" aria-hidden />
                Atrasado
              </span>
            ) : null}
          </span>
        </span>
        <button
          type="button"
          disabled={pending}
          onClick={beginEdit}
          aria-label={`Editar lembrete ${task.title}`}
          className="mt-0.5 shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Pencil className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </li>
  );
}