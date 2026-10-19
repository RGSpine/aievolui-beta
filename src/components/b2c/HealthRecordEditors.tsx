"use client";

import { useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  updateHealthConsultationReview,
  updateHealthPanoramaReview,
  type HealthMapConsultationView,
} from "@/app/actions/b2c-health";

function EditableList({
  label,
  items,
  onChange,
  disabled,
}: {
  label: string;
  items: string[];
  onChange: (next: string[]) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum item.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, index) => (
            <li key={index} className="flex items-center gap-2">
              <Input
                value={item}
                aria-label={`${label} ${index + 1}`}
                disabled={disabled}
                className="min-h-[2.75rem]"
                onChange={(event) =>
                  onChange(items.map((value, i) => (i === index ? event.target.value.slice(0, 400) : value)))
                }
              />
              <button
                type="button"
                disabled={disabled}
                aria-label={`Remover ${label} ${index + 1}`}
                className="inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                onClick={() => onChange(items.filter((_, i) => i !== index))}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-[2.75rem]"
        disabled={disabled || items.length >= 12}
        onClick={() => onChange([...items, ""])}
      >
        <Plus className="mr-1.5 h-4 w-4" />
        Adicionar
      </Button>
    </div>
  );
}

export function HealthConsultationEditor({
  healthProfileId,
  consult,
  onClose,
  onSaved,
}: {
  healthProfileId: string;
  consult: HealthMapConsultationView;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [explanation, setExplanation] = useState(consult.translatedExplanation);
  const [professionalName, setProfessionalName] = useState(consult.professionalName ?? "");
  const [specialty, setSpecialty] = useState(consult.specialty ?? "");
  const [recommendations, setRecommendations] = useState(consult.recommendations);
  const [attentionPoints, setAttentionPoints] = useState(consult.attentionPoints);
  const [orientations, setOrientations] = useState(consult.orientations);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!explanation.trim()) {
      toast.error("A explicação não pode ficar vazia.");
      return;
    }
    setSaving(true);
    try {
      const result = await updateHealthConsultationReview({
        healthProfileId,
        summaryId: consult.id,
        explanation,
        professionalName,
        specialty,
        recommendations: recommendations.map((item) => item.trim()).filter(Boolean),
        attentionPoints: attentionPoints.map((item) => item.trim()).filter(Boolean),
        orientations: orientations.map((item) => item.trim()).filter(Boolean),
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Consulta corrigida. O que você apagou não volta no panorama.");
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 border-t border-border px-3 py-4 sm:px-4">
      <p className="text-xs text-muted-foreground">
        Apague o que a IA escreveu e não foi dito na consulta. Itens removidos não são recolocados
        quando o mapa atualizar o panorama.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`pro-${consult.id}`}>Profissional</Label>
          <Input
            id={`pro-${consult.id}`}
            value={professionalName}
            disabled={saving}
            className="min-h-[2.75rem]"
            onChange={(event) => setProfessionalName(event.target.value.slice(0, 200))}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`spec-${consult.id}`}>Especialidade</Label>
          <Input
            id={`spec-${consult.id}`}
            value={specialty}
            disabled={saving}
            className="min-h-[2.75rem]"
            onChange={(event) => setSpecialty(event.target.value.slice(0, 200))}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`exp-${consult.id}`}>O que foi dito</Label>
        <Textarea
          id={`exp-${consult.id}`}
          value={explanation}
          rows={6}
          disabled={saving}
          className="text-base leading-relaxed"
          onChange={(event) => setExplanation(event.target.value.slice(0, 12_000))}
        />
      </div>
      <EditableList label="Recomendações" items={recommendations} onChange={setRecommendations} disabled={saving} />
      <EditableList label="Pontos de atenção" items={attentionPoints} onChange={setAttentionPoints} disabled={saving} />
      <EditableList label="Orientações" items={orientations} onChange={setOrientations} disabled={saving} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" className="min-h-[2.75rem]" disabled={saving} onClick={onClose}>
          Cancelar
        </Button>
        <Button type="button" className="min-h-[2.75rem]" disabled={saving} onClick={() => void save()}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Salvar correção
        </Button>
      </div>
    </div>
  );
}

export function HealthPanoramaEditor({
  healthProfileId,
  panorama,
  onClose,
  onSaved,
}: {
  healthProfileId: string;
  panorama: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState(panorama);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const result = await updateHealthPanoramaReview({
        healthProfileId,
        panorama: draft,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Panorama corrigido. Frases apagadas não voltam na próxima atualização.");
      onSaved();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <Textarea
        value={draft}
        rows={6}
        disabled={saving}
        aria-label="Panorama de saúde"
        className="text-base leading-relaxed"
        onChange={(event) => setDraft(event.target.value.slice(0, 6_000))}
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" className="min-h-[2.75rem]" disabled={saving} onClick={onClose}>
          Cancelar
        </Button>
        <Button type="button" className="min-h-[2.75rem]" disabled={saving} onClick={() => void save()}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Salvar panorama
        </Button>
      </div>
    </div>
  );
}
