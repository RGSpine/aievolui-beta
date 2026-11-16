"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { addHealthJournalEntry, updateHealthJournalEntry } from "@/app/actions/b2c-health";
import { AgendaAudioRecorder } from "@/components/dashboard/AgendaAudioRecorder";
import {
  journalSourceLabel,
  type HealthJournalEntryView,
} from "@/lib/b2c/health-journal-display";
import {
  MAX_HEALTH_JOURNAL_AUDIO_SECONDS,
  MAX_HEALTH_JOURNAL_CHARS,
} from "@/lib/b2c/schemas";
import { Button } from "@/components/ui/button";
import { ShareHealthUpdateButton } from "@/components/b2c/ShareHealthUpdateButton";

export function HealthJournalPanel({
  healthProfileId,
  entries,
  minorProfile = false,
}: {
  healthProfileId: string;
  entries: HealthJournalEntryView[];
  /** Perfil de menor de idade: exige consentimento ao compartilhar. */
  minorProfile?: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pending, startTransition] = useTransition();
  const [transcribing, setTranscribing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");

  function save() {
    const body = text.trim();
    if (body.length < 4) {
      toast.message("Escreva um pouco mais sobre como você está.");
      return;
    }
    startTransition(async () => {
      const result = await addHealthJournalEntry({ healthProfileId, body });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setText("");
      toast.success("Relato guardado no seu mapa.");
      router.refresh();
    });
  }

  async function saveAudio(blob: Blob) {
    const formData = new FormData();
    formData.set("healthProfileId", healthProfileId);
    formData.set("audio", blob, "relato.webm");
    const note = text.trim();
    if (note.length >= 4) formData.set("note", note);
    setTranscribing(true);
    try {
      const response = await fetch("/api/b2c/health-journal", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!response.ok) {
        toast.error(payload?.error ?? "Não foi possível guardar o áudio.");
        return;
      }
      setText("");
      toast.success("Relato em áudio guardado no seu mapa.");
      router.refresh();
    } catch {
      toast.error("Não foi possível enviar o áudio.");
    } finally {
      setTranscribing(false);
    }
  }

  function startEdit(entry: HealthJournalEntryView) {
    setEditingId(entry.id);
    setEditBody(entry.body);
  }

  function saveEdit(entryId: string) {
    startTransition(async () => {
      const result = await updateHealthJournalEntry({
        healthProfileId,
        entryId,
        body: editBody,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setEditingId(null);
      toast.success("Relato corrigido.");
      router.refresh();
    });
  }

  const busy = pending || transcribing;

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <label
          htmlFor="health-journal-body"
          className="text-sm font-medium text-foreground"
        >
          Escrever
        </label>
        <textarea
          id="health-journal-body"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={MAX_HEALTH_JOURNAL_CHARS}
          rows={8}
          disabled={busy}
          placeholder="Pode ser longo: como começou, o que sentiu durante o dia, o que piorou ou melhorou…"
          className="min-h-[10rem] w-full resize-y rounded-xl border border-input bg-background px-3 py-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            {text.length.toLocaleString("pt-BR")} /{" "}
            {MAX_HEALTH_JOURNAL_CHARS.toLocaleString("pt-BR")} caracteres
          </p>
          <Button
            type="button"
            className="min-h-[2.75rem] shrink-0"
            disabled={busy || text.trim().length < 4}
            onClick={save}
          >
            {pending ? "Salvando…" : "Guardar texto"}
          </Button>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-background/80 p-3 sm:p-4">
        <div>
          <p className="text-sm font-medium text-foreground">Gravar</p>
          <p className="text-xs text-muted-foreground">
            Até {MAX_HEALTH_JOURNAL_AUDIO_SECONDS / 60} minutos. O áudio vira o
            texto do diário, palavra por palavra. Se algo sair errado, use
            Corrigir. Se você já escreveu acima, os dois entram juntos.
          </p>
        </div>
        <AgendaAudioRecorder
          maxSeconds={MAX_HEALTH_JOURNAL_AUDIO_SECONDS}
          disabled={busy}
          processing={transcribing}
          processingLabel="Transcrevendo o relato…"
          limitDescription={`O relato em áudio pode ter até ${MAX_HEALTH_JOURNAL_AUDIO_SECONDS / 60} minutos.`}
          exampleText="Fale com calma: o que sentiu, quando começou e como está agora."
          onAudioReady={(blob) => void saveAudio(blob)}
          stopHintAction="no seu diário de saúde"
          stopHintVariant="patient"
        />
      </div>

      <p className="text-xs text-muted-foreground">
        Fica no seu mapa e pode ser visto pelo profissional com quem você tem consulta. Não se mistura com a gravação da consulta.
      </p>

      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Ainda não há relatos.
        </p>
      ) : (
        <ul className="space-y-2">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="rounded-xl border border-border bg-background px-3 py-3"
            >
              <p className="text-xs text-muted-foreground">
                {new Date(entry.createdAt).toLocaleString("pt-BR", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
                {" · "}
                {journalSourceLabel(entry.source)}
              </p>
              {editingId === entry.id ? (
                <div className="mt-2 space-y-2">
                  <textarea
                    value={editBody}
                    maxLength={MAX_HEALTH_JOURNAL_CHARS}
                    rows={6}
                    aria-label="Corrigir relato"
                    disabled={busy}
                    onChange={(event) => setEditBody(event.target.value)}
                    className="min-h-[8rem] w-full resize-y rounded-xl border border-input bg-background px-3 py-3 text-sm leading-relaxed text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-[2.75rem]"
                      disabled={busy}
                      onClick={() => setEditingId(null)}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="button"
                      className="min-h-[2.75rem]"
                      disabled={busy || editBody.trim().length < 4}
                      onClick={() => saveEdit(entry.id)}
                    >
                      Salvar correção
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                    {entry.body}
                  </p>
                  <button
                    type="button"
                    onClick={() => startEdit(entry)}
                    className="mt-2 inline-flex min-h-[2.75rem] items-center text-sm font-medium text-primary hover:underline"
                  >
                    Corrigir
                  </button>
                  <ShareHealthUpdateButton
                    healthProfileId={healthProfileId}
                    sourceId={entry.id}
                    kind="JOURNAL"
                    label="Compartilhar com um profissional"
                    requiresGuardianConsent={minorProfile}
                  />
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
