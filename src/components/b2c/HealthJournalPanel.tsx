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
import { journalBodyForDisplay } from "@/lib/b2c/journal-structured";
import {
  JournalDomainForm,
  type JournalDomainDraft,
} from "@/components/b2c/JournalDomainForm";
import {
  MAX_HEALTH_JOURNAL_AUDIO_SECONDS,
  MAX_HEALTH_JOURNAL_CHARS,
} from "@/lib/b2c/schemas";
import { Button } from "@/components/ui/button";
import { ShareHealthUpdateButton } from "@/components/b2c/ShareHealthUpdateButton";
import Link from "next/link";
import { Siren, TriangleAlert } from "lucide-react";
import {
  buildJournalUrgentBanner,
  type JournalUrgentBanner as JournalUrgentBannerModel,
  type JournalUrgentBannerTriage,
} from "@/lib/b2c/journal-urgent-banner";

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
  const [domains, setDomains] = useState<JournalDomainDraft>({});
  // Aviso de urgência vindo da triagem do servidor. Persiste na tela até o
  // paciente trocar de seção: um susto que some no próximo clique não protege.
  const [urgentBanner, setUrgentBanner] = useState<JournalUrgentBannerModel | null>(
    null,
  );

  function save() {
    const body = text.trim();
    const hasDomains = Object.keys(domains).length > 0;
    if (body.length < 4 && !hasDomains) {
      toast.message("Escreva um pouco mais sobre como você está.");
      return;
    }
    startTransition(async () => {
      const result = await addHealthJournalEntry({
        healthProfileId,
        body,
        domains: hasDomains ? { domains, source: "form" } : undefined,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setText("");
      setDomains({});
      // Relato escrito passa pela mesma triagem do áudio: o aviso de urgência
      // vale aqui também.
      const banner = buildJournalUrgentBanner(result.triage);
      setUrgentBanner(banner);
      if (banner) {
        toast.warning(banner.title);
      } else {
        toast.success("Relato guardado no seu mapa.");
      }
      router.refresh();
    });
  }

  async function saveAudio(blob: Blob, durationSec: number) {
    const formData = new FormData();
    formData.set("healthProfileId", healthProfileId);
    formData.set("audio", blob, "relato.webm");
    formData.set("durationSec", String(Math.round(durationSec)));
    const note = text.trim();
    if (note.length >= 4) formData.set("note", note);
    if (Object.keys(domains).length > 0) {
      formData.set("domains", JSON.stringify({ domains, source: "form" }));
    }
    setTranscribing(true);
    try {
      const response = await fetch("/api/b2c/health-journal", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        triage?: JournalUrgentBannerTriage | null;
      } | null;
      if (!response.ok) {
        toast.error(payload?.error ?? "Não foi possível guardar o áudio.");
        return;
      }
      setText("");
      setDomains({});
      // O relato foi salvo. Se a triagem acusou risco, o aviso aparece MESMO
      // assim — salvar com sucesso não é o mesmo que estar bem.
      const banner = buildJournalUrgentBanner(payload?.triage);
      setUrgentBanner(banner);
      if (banner) {
        toast.warning(banner.title);
      } else {
        toast.success("Relato em áudio guardado no seu mapa.");
      }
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
      // Re-triagem: se a edição acendeu um red flag, o aviso aparece também.
      const banner = buildJournalUrgentBanner(result.triage);
      if (banner) setUrgentBanner(banner);
      router.refresh();
    });
  }

  const busy = pending || transcribing;

  return (
    <div className="space-y-5">
      {urgentBanner ? (
        <section
          role="alert"
          aria-live="assertive"
          className={
            urgentBanner.tone === "emergency"
              ? "space-y-2 rounded-xl border border-destructive/40 bg-destructive/10 p-4"
              : "space-y-2 rounded-xl border border-warning/40 bg-warning/10 p-4"
          }
        >
          <header className="flex items-start gap-2">
            {urgentBanner.tone === "emergency" ? (
              <Siren
                className="mt-0.5 h-5 w-5 shrink-0 text-destructive"
                aria-hidden
              />
            ) : (
              <TriangleAlert
                className="mt-0.5 h-5 w-5 shrink-0 text-warning"
                aria-hidden
              />
            )}
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-foreground">
                {urgentBanner.title}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-foreground/90">
                {urgentBanner.body}
              </p>
            </div>
          </header>
          <div className="flex flex-col-reverse gap-2 pl-7 sm:flex-row">
            <Button type="button" variant="outline" className="min-h-[2.75rem]" asChild>
              <Link href={urgentBanner.actionHref}>{urgentBanner.actionLabel}</Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="min-h-[2.75rem]"
              onClick={() => setUrgentBanner(null)}
            >
              Entendi
            </Button>
          </div>
          <p className="pl-7 text-xs text-muted-foreground">
            Este aviso é automático e não substitui avaliação profissional.
          </p>
        </section>
      ) : null}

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
            disabled={busy || (text.trim().length < 4 && Object.keys(domains).length === 0)}
            onClick={save}
          >
            {pending ? "Salvando…" : "Guardar texto"}
          </Button>
        </div>
        <JournalDomainForm value={domains} onChange={setDomains} disabled={busy} />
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
          onAudioReady={(blob, durationSec) => void saveAudio(blob, durationSec)}
          stopHintAction="no seu diário de saúde"
          stopHintVariant="patient"
          persistChunks={false}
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
          {entries.map((entry) => {
            const parsed = journalBodyForDisplay(entry);
            return (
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
                    {parsed.text || "(sem texto — apenas medidas)"}
                  </p>
                  {parsed.declared ? (
                    <p className="mt-2 rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs text-muted-foreground">
                      {parsed.declared}
                    </p>
                  ) : null}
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
            );
          })}
        </ul>
      )}
    </div>
  );
}
