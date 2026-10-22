"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { setHealthShare } from "@/app/actions/b2c-health";
import type {
  CareTimelineEvent,
  HealthShareCandidate,
} from "@/lib/b2c/care-timeline-display";
import { cn } from "@/lib/utils";

export function CareTimelinePanel({
  healthProfileId,
  events,
  candidates,
}: {
  healthProfileId: string;
  events: CareTimelineEvent[];
  candidates: HealthShareCandidate[];
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(candidate: HealthShareCandidate) {
    setPendingId(candidate.professionalProfileId);
    startTransition(async () => {
      const result = await setHealthShare({
        healthProfileId,
        professionalProfileId: candidate.professionalProfileId,
        shared: !candidate.shared,
      });
      setPendingId(null);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(
        candidate.shared
          ? "Acesso retirado."
          : `${candidate.name} passa a ver esta linha.`,
      );
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-foreground">
          Quem pode ver
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          A linha reúne relatos e consultas gravadas, do mais antigo ao mais
          recente. O chat usa esta mesma ordem.
        </p>
        {candidates.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Quando você reservar uma consulta, o profissional aparece aqui para
            você escolher se compartilha.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {candidates.map((candidate) => (
              <li
                key={candidate.professionalProfileId}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-3 py-3"
              >
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-foreground">
                    {candidate.name}
                  </span>
                  {candidate.specialty ? (
                    <span className="block text-xs text-muted-foreground">
                      {candidate.specialty}
                    </span>
                  ) : null}
                </span>
                <button
                  type="button"
                  disabled={pending && pendingId === candidate.professionalProfileId}
                  onClick={() => toggle(candidate)}
                  className={cn(
                    "min-h-[2.5rem] shrink-0 rounded-full border px-3 text-sm font-medium",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    candidate.shared
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-card text-foreground",
                  )}
                >
                  {candidate.shared ? "Compartilhado" : "Compartilhar"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Grave uma consulta ou guarde um relato para a linha começar.
        </p>
      ) : (
        <ol className="relative space-y-0 border-l border-border pl-4">
          {events.map((event) => (
            <li key={event.id} className="relative pb-5">
              <span
                className={cn(
                  "absolute -left-[1.3rem] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-card",
                  event.kind === "journal" ? "bg-primary" : "bg-clinical",
                )}
                aria-hidden
              />
              <p className="text-xs text-muted-foreground">
                {new Date(event.at).toLocaleString("pt-BR", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
                {" · "}
                {event.kind === "journal" ? "Relato" : "Consulta"}
              </p>
              <p className="mt-0.5 text-sm font-medium text-foreground">
                {event.title}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {event.body}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
