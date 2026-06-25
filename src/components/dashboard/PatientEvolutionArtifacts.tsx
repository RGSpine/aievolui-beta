"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ListChecks,
  UserCircle,
  Copy,
  Mail,
  MessageCircle,
  Download,
  Check,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { toggleProfessionalActionItemCompleted } from "@/app/actions/patient";
import type {
  PatientHandoutStored,
  ProfessionalActionsStored,
} from "@/lib/evolution-artifacts";

function buildPatientHandoutText(
  patientName: string,
  handout: PatientHandoutStored
): string {
  const lines: string[] = [
    `Orientações — ${patientName}`,
    "",
  ];
  if (handout.summary) {
    lines.push(handout.summary, "");
  }
  handout.bullets.forEach((b, i) => {
    lines.push(`${i + 1}. ${b}`);
  });
  return lines.join("\n").trim();
}

interface PatientEvolutionArtifactsProps {
  patientName: string;
  professionalActions: ProfessionalActionsStored | null | undefined;
  patientHandout: PatientHandoutStored | null | undefined;
  /** Quando definidos, cada item mostra check para marcar conclusão (persiste na última evolução). */
  patientId?: string;
  latestEvolutionId?: string | null;
  onPersistedChange?: () => void | Promise<void>;
}

export function PatientEvolutionArtifacts({
  patientName,
  professionalActions,
  patientHandout,
  patientId,
  latestEvolutionId,
  onPersistedChange,
}: PatientEvolutionArtifactsProps) {
  const [pendingIdx, setPendingIdx] = useState<number | null>(null);
  const canToggleChecks = Boolean(patientId && latestEvolutionId);

  const handleToggleAction = async (itemIndex: number) => {
    if (!patientId || !latestEvolutionId) return;
    setPendingIdx(itemIndex);
    try {
      const result = await toggleProfessionalActionItemCompleted(patientId, itemIndex);
      if (!result.success) {
        toast.error(result.error || "Não foi possível atualizar a ação");
        return;
      }
      toast.success("Status da ação atualizado");
      await onPersistedChange?.();
    } finally {
      setPendingIdx(null);
    }
  };
  const hasProf =
    professionalActions && professionalActions.items.length > 0;
  const hasPatient =
    patientHandout &&
    (patientHandout.bullets.length > 0 ||
      (patientHandout.summary && patientHandout.summary.trim().length > 0));

  const handoutPlain = useMemo(() => {
    if (!patientHandout || !hasPatient) return "";
    return buildPatientHandoutText(patientName, patientHandout);
  }, [patientName, patientHandout, hasPatient]);

  const copyHandout = async () => {
    if (!handoutPlain) return;
    try {
      await navigator.clipboard.writeText(handoutPlain);
      toast.success("Texto copiado para a área de transferência.");
    } catch {
      toast.error("Não foi possível copiar.");
    }
  };

  const downloadTxt = () => {
    if (!handoutPlain) return;
    const blob = new Blob([handoutPlain], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `orientacoes-${patientName.replace(/[^\w\-]+/g, "-").slice(0, 40)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Arquivo .txt baixado.");
  };

  const mailtoLink = useMemo(() => {
    if (!handoutPlain) return "#";
    const subject = encodeURIComponent(
      `Orientações de cuidado — ${patientName}`
    );
    const body = encodeURIComponent(handoutPlain);
    return `mailto:?subject=${subject}&body=${body}`;
  }, [handoutPlain, patientName]);

  const whatsappLink = useMemo(() => {
    if (!handoutPlain) return "#";
    return `https://wa.me/?text=${encodeURIComponent(handoutPlain)}`;
  }, [handoutPlain]);

  if (!hasProf && !hasPatient) {
    return (
      <Card
        id="evolucao-artifacts"
        className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-8 scroll-mt-24"
      >
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2 text-slate-700 dark:text-slate-200">
            <ListChecks className="h-5 w-5 text-slate-400" />
            Ações (profissional) e orientações (paciente)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Nenhuma ação ou orientação foi extraída na última evolução. Elas
            aparecem automaticamente quando a IA identificar conteúdo adequado
            ao gerar a evolução.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div
      id="evolucao-artifacts"
      className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8 scroll-mt-24"
    >
      {hasProf && (
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 border-l-4 border-l-indigo-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2 text-slate-900 dark:text-slate-100">
              <ListChecks className="h-5 w-5 text-indigo-500" />
              Para você (profissional)
            </CardTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pontos de ação sugeridos com base na última evolução. Ative as
              notificações push no dashboard para receber lembretes.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <ul className="space-y-2 text-sm">
              {professionalActions!.items.map((item, idx) => (
                <li
                  key={`${item.label}-${idx}`}
                  className={cn(
                    "flex gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/80 p-3 border border-slate-200/80 dark:border-slate-700",
                    item.completed === true && "opacity-75 border-slate-300/60 dark:border-slate-600"
                  )}
                >
                  {canToggleChecks && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className={cn(
                        "h-9 w-9 shrink-0 rounded-full border-2",
                        item.completed === true
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                          : "border-slate-300 dark:border-slate-600 text-slate-500 hover:border-indigo-400"
                      )}
                      disabled={pendingIdx === idx}
                      aria-pressed={item.completed === true}
                      aria-label={
                        item.completed === true
                          ? "Marcar ação como pendente"
                          : "Marcar ação como concluída"
                      }
                      onClick={() => handleToggleAction(idx)}
                    >
                      {pendingIdx === idx ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4" strokeWidth={2.5} />
                      )}
                    </Button>
                  )}
                  <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span
                      className={cn(
                        "font-medium text-slate-800 dark:text-slate-100",
                        item.completed === true && "line-through text-slate-500 dark:text-slate-400"
                      )}
                    >
                      {item.label}
                    </span>
                    {item.priority && (
                      <Badge variant="secondary" className="text-[10px]">
                        {item.priority}
                      </Badge>
                    )}
                    {item.type && (
                      <span className="text-[10px] uppercase text-slate-500">
                        {item.type}
                      </span>
                    )}
                  </div>
                  {item.rationale && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {item.rationale}
                    </p>
                  )}
                  {item.dueHint && (
                    <p className="mt-1 text-[11px] text-green-700 dark:text-green-400">
                      Prazo: {item.dueHint}
                    </p>
                  )}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {hasPatient && patientHandout && (
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 border-l-4 border-l-emerald-500">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2 text-slate-900 dark:text-slate-100">
              <UserCircle className="h-5 w-5 text-emerald-500" />
              Para o paciente
            </CardTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Linguagem acessível para compartilhar — distinto das suas tarefas
              internas.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {patientHandout.summary && (
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {patientHandout.summary}
              </p>
            )}
            <ul className="list-decimal pl-5 space-y-2 text-sm text-slate-700 dark:text-slate-200">
              {patientHandout.bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 text-black dark:text-black disabled:text-black/50 dark:disabled:text-black/50"
                onClick={copyHandout}
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-black dark:text-black disabled:text-black/50 dark:disabled:text-black/50"
                asChild
              >
                <a href={mailtoLink}>
                  <Mail className="h-3.5 w-3.5 mr-1.5 inline" />
                  E-mail
                </a>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-black dark:text-black disabled:text-black/50 dark:disabled:text-black/50"
                asChild
              >
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle className="h-3.5 w-3.5 mr-1.5 inline" />
                  WhatsApp
                </a>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-1.5 text-black dark:text-black disabled:text-black/50 dark:disabled:text-black/50"
                onClick={downloadTxt}
              >
                <Download className="h-3.5 w-3.5" />
                .txt
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
