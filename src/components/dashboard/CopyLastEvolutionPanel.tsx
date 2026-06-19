"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getLastEvolutionCopyDraft } from "@/app/actions/patient";
import type { EvolutionCopyDraft } from "@/lib/evolution-copy-draft";
import { cn } from "@/lib/utils";

type Props = {
  patientId: string | null;
  /** Quando true (ex.: ?copyLast=1), aplica o rascunho assim que carregar. */
  autoApply?: boolean;
  hasExistingText: boolean;
  onApply: (content: string) => void;
  className?: string;
};

export function CopyLastEvolutionPanel({
  patientId,
  autoApply = false,
  hasExistingText,
  onApply,
  className,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<EvolutionCopyDraft | null>(null);
  const [applied, setApplied] = useState(false);
  const [autoApplied, setAutoApplied] = useState(false);

  const loadDraft = useCallback(async () => {
    if (!patientId) {
      setDraft(null);
      return;
    }
    setLoading(true);
    try {
      const res = await getLastEvolutionCopyDraft(patientId);
      if (!res.success) {
        toast.error(res.error);
        setDraft(null);
        return;
      }
      setDraft(res.data);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    setApplied(false);
    setAutoApplied(false);
    void loadDraft();
  }, [loadDraft]);

  const applyDraft = useCallback(
    (content: string, silent = false) => {
      if (hasExistingText && !silent) {
        const ok = window.confirm(
          "Substituir o texto atual pelo conteúdo da última evolução? Você poderá gravar áudio em seguida para a IA mesclar as alterações.",
        );
        if (!ok) return;
      }
      onApply(content);
      setApplied(true);
      if (!silent) {
        toast.success("Última evolução carregada como base — grave ou edite o que mudou hoje.");
      }
    },
    [hasExistingText, onApply],
  );

  useEffect(() => {
    if (!autoApply || autoApplied || !draft || applied) return;
    applyDraft(draft.content, true);
    setAutoApplied(true);
    toast.success("Última evolução carregada como base.");
  }, [autoApply, autoApplied, draft, applied, applyDraft]);

  if (!patientId || loading) {
    if (!patientId) return null;
    return (
      <div
        className={cn(
          "mb-6 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400",
          className,
        )}
      >
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        A carregar evolução anterior…
      </div>
    );
  }

  if (!draft) return null;

  return (
    <div
      className={cn(
        "mb-6 rounded-xl border border-violet-200/80 bg-violet-50/80 px-4 py-3 dark:border-violet-500/30 dark:bg-violet-950/30",
        className,
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-violet-900 dark:text-violet-100">
            Última evolução — {draft.dateLabel}
          </p>
          <p className="mt-1 line-clamp-3 text-sm text-violet-900/85 dark:text-violet-100/85">
            {draft.preview}
          </p>
          <p className="mt-2 text-xs text-violet-800/70 dark:text-violet-200/70">
            Use como base e grave áudio ou edite manualmente; a IA pode mesclar o que mudou hoje.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 border-violet-300 bg-white/90 text-violet-900 hover:bg-white dark:border-violet-500/40 dark:bg-slate-900/60 dark:text-violet-100"
          disabled={applied && autoApply}
          onClick={() => applyDraft(draft.content)}
        >
          <Copy className="mr-2 h-4 w-4" aria-hidden />
          {applied ? "Base carregada" : "Usar como base"}
        </Button>
      </div>
    </div>
  );
}
