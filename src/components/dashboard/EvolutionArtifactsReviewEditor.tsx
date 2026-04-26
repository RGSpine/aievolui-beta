"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type {
  PatientHandoutStored,
  ProfessionalActionItem,
  ProfessionalActionsStored,
} from "@/lib/evolution-artifacts";
import { EVOLUTION_ARTIFACTS_VERSION } from "@/lib/evolution-artifacts";
import { ListChecks, Plus, Trash2, UserCircle } from "lucide-react";

const ACTION_TYPES = [
  { value: "", label: "Tipo (opcional)" },
  { value: "schedule_exam", label: "Agendar exame" },
  { value: "message", label: "Mensagem / contato" },
  { value: "spreadsheet", label: "Planilha / registro" },
  { value: "referral", label: "Encaminhamento" },
  { value: "nutrition_plan", label: "Plano alimentar" },
  { value: "custom", label: "Outro" },
] as const;

const PRIORITIES = [
  { value: "", label: "Prioridade" },
  { value: "low", label: "Baixa" },
  { value: "medium", label: "Média" },
  { value: "high", label: "Alta" },
] as const;

function normalizeProfessionalActions(stored: ProfessionalActionsStored): ProfessionalActionsStored {
  return {
    v: EVOLUTION_ARTIFACTS_VERSION,
    items: stored.items.slice(0, 20).map((i) => ({
      label: i.label.slice(0, 500),
      type: i.type?.slice(0, 80) || undefined,
      rationale: i.rationale?.slice(0, 2000) || undefined,
      priority:
        i.priority === "low" || i.priority === "medium" || i.priority === "high"
          ? i.priority
          : undefined,
      dueHint: i.dueHint?.slice(0, 200) || undefined,
      completed: typeof i.completed === "boolean" ? i.completed : undefined,
    })),
  };
}

function normalizePatientHandout(stored: PatientHandoutStored): PatientHandoutStored {
  const bullets = stored.bullets
    .map((b) => b.trim())
    .filter(Boolean)
    .slice(0, 30)
    .map((b) => b.slice(0, 2000));
  const summary = stored.summary?.trim().slice(0, 4000);
  return {
    v: EVOLUTION_ARTIFACTS_VERSION,
    bullets,
    summary: summary && summary.length > 0 ? summary : undefined,
  };
}

/** Converte rascunho da UI em objetos persistíveis (JSON Evolution), sem alterar o texto da evolução. */
export function evolutionArtifactsForPersistence(
  prof: ProfessionalActionsStored,
  handout: PatientHandoutStored
): {
  professionalActions: ProfessionalActionsStored | undefined;
  patientHandout: PatientHandoutStored | undefined;
} {
  const p = normalizeProfessionalActions(prof);
  const items = p.items.filter((i) => i.label.trim().length > 0);
  const h = normalizePatientHandout(handout);
  const hasHandout =
    (h.summary && h.summary.trim().length > 0) || h.bullets.length > 0;

  return {
    professionalActions:
      items.length > 0 ? { v: EVOLUTION_ARTIFACTS_VERSION, items } : undefined,
    patientHandout: hasHandout ? h : undefined,
  };
}

interface EvolutionArtifactsReviewEditorProps {
  professionalActions: ProfessionalActionsStored;
  patientHandout: PatientHandoutStored;
  onProfessionalActionsChange: (next: ProfessionalActionsStored) => void;
  onPatientHandoutChange: (next: PatientHandoutStored) => void;
}

export function EvolutionArtifactsReviewEditor({
  professionalActions,
  patientHandout,
  onProfessionalActionsChange,
  onPatientHandoutChange,
}: EvolutionArtifactsReviewEditorProps) {
  const updateItem = (index: number, patch: Partial<ProfessionalActionItem>) => {
    const items = professionalActions.items.map((it, i) =>
      i === index ? { ...it, ...patch } : it
    );
    onProfessionalActionsChange(
      normalizeProfessionalActions({
        v: EVOLUTION_ARTIFACTS_VERSION,
        items,
      })
    );
  };

  const addItem = () => {
    if (professionalActions.items.length >= 20) return;
    onProfessionalActionsChange({
      v: EVOLUTION_ARTIFACTS_VERSION,
      items: [
        ...professionalActions.items,
        {
          label: "",
          type: undefined,
          rationale: undefined,
          priority: undefined,
          dueHint: undefined,
        },
      ],
    });
  };

  const removeItem = (index: number) => {
    onProfessionalActionsChange({
      v: EVOLUTION_ARTIFACTS_VERSION,
      items: professionalActions.items.filter((_, i) => i !== index),
    });
  };

  const bulletsText = patientHandout.bullets.join("\n");

  return (
    <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-6">
      <CardHeader className="pb-2">
        <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2 text-base">
          <ListChecks className="h-5 w-5 text-indigo-500 shrink-0" />
          Ações (profissional) e orientações (paciente)
        </CardTitle>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Editáveis aqui e gravados nos campos específicos da evolução (não entram no texto da
          transcrição técnica acima). Úteis para checklist do profissional e handout ao paciente.
        </p>
      </CardHeader>
      <CardContent className="space-y-8">
        <section className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 border-l-4 border-l-indigo-500 bg-slate-50/80 dark:bg-slate-800/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Pontos de ação — profissional
            </h3>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1 text-black dark:text-black disabled:text-black/50 dark:disabled:text-black/50"
              onClick={addItem}
              disabled={professionalActions.items.length >= 20}
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar
            </Button>
          </div>
          {professionalActions.items.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Nenhum item. Adicione manualmente ou aguarde a IA ao processar áudio/exames.
            </p>
          ) : (
            <ul className="space-y-4">
              {professionalActions.items.map((item, idx) => (
                <li
                  key={idx}
                  className="rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 p-3 space-y-2"
                >
                  <div className="flex justify-between gap-2">
                    <Label className="text-xs text-slate-600 dark:text-slate-400">
                      Descrição da ação
                    </Label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-red-600 hover:text-red-700 hover:bg-red-500/10 shrink-0"
                      onClick={() => removeItem(idx)}
                      aria-label="Remover ação"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <Textarea
                    className="min-h-[56px] text-sm bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700"
                    value={item.label}
                    onChange={(e) => updateItem(idx, { label: e.target.value })}
                    placeholder="Ex.: Agendar retorno em 15 dias"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs text-slate-500">Tipo</Label>
                      <select
                        className="mt-1 w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                        value={item.type ?? ""}
                        onChange={(e) =>
                          updateItem(idx, {
                            type: e.target.value || undefined,
                          })
                        }
                      >
                        {ACTION_TYPES.map((t) => (
                          <option key={t.value || "empty"} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label className="text-xs text-slate-500">Prioridade</Label>
                      <select
                        className="mt-1 w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                        value={item.priority ?? ""}
                        onChange={(e) =>
                          updateItem(idx, {
                            priority:
                              e.target.value === "low" ||
                              e.target.value === "medium" ||
                              e.target.value === "high"
                                ? e.target.value
                                : undefined,
                          })
                        }
                      >
                        {PRIORITIES.map((p) => (
                          <option key={p.value || "empty"} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <Label className="text-xs text-slate-500">Prazo / lembrete</Label>
                      <Input
                        className="text-sm bg-white dark:bg-slate-950"
                        value={item.dueHint ?? ""}
                        onChange={(e) => updateItem(idx, { dueHint: e.target.value || undefined })}
                        placeholder="Ex.: em 2 semanas"
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-slate-500">Notas (opcional)</Label>
                      <Input
                        className="text-sm bg-white dark:bg-slate-950"
                        value={item.rationale ?? ""}
                        onChange={(e) =>
                          updateItem(idx, { rationale: e.target.value || undefined })
                        }
                        placeholder="Contexto breve"
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 border-l-4 border-l-emerald-500 bg-slate-50/80 dark:bg-slate-800/40 p-4">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <UserCircle className="h-4 w-4 text-emerald-500" />
            Orientações ao paciente (handout)
          </h3>
          <div>
            <Label className="text-xs text-slate-500">Resumo (opcional)</Label>
            <Textarea
              className="mt-1 min-h-[72px] text-sm bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700"
              value={patientHandout.summary ?? ""}
              onChange={(e) =>
                onPatientHandoutChange(
                  normalizePatientHandout({
                    v: EVOLUTION_ARTIFACTS_VERSION,
                    bullets: patientHandout.bullets,
                    summary: e.target.value,
                  })
                )
              }
              placeholder="Parágrafo em linguagem acessível para o paciente"
            />
          </div>
          <div>
            <Label className="text-xs text-slate-500">Pontos (um por linha)</Label>
            <Textarea
              className="mt-1 min-h-[120px] text-sm bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700"
              value={bulletsText}
              onChange={(e) =>
                onPatientHandoutChange(
                  normalizePatientHandout({
                    v: EVOLUTION_ARTIFACTS_VERSION,
                    summary: patientHandout.summary,
                    bullets: e.target.value.split("\n"),
                  })
                )
              }
              placeholder={
                "Ex.: Tomar medicação conforme prescrito\nProcurar o pronto-socorro se..."
              }
            />
          </div>
        </section>
      </CardContent>
    </Card>
  );
}
