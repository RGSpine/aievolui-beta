"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, Send, Stethoscope, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getPatientHealthChatMessages } from "@/app/actions/b2c-health";
import type { HealthChatMessageView } from "@/lib/b2c/health-chat-display";
import { cn } from "@/lib/utils";

type Props = {
  healthProfileId: string;
  profileName: string;
  open?: boolean;
  onClose?: () => void;
  /** Quando true, omitimos o cabeçalho/borda externa (já está numa zona do mapa). */
  embedded?: boolean;
};

export function HealthChatPanel({
  healthProfileId,
  profileName,
  open = true,
  onClose,
  embedded = false,
}: Props) {
  const [messages, setMessages] = useState<HealthChatMessageView[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    void getPatientHealthChatMessages({ healthProfileId }).then((result) => {
      if (result.success) setMessages(result.messages);
      setLoading(false);
    });
  }, [healthProfileId, open]);

  useEffect(() => {
    if (!open) return;
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, open]);

  if (!open) return null;

  function send() {
    const trimmed = text.trim();
    if (!trimmed || isPending) return;
    setText("");
    startTransition(async () => {
      try {
        const response = await fetch("/api/b2c/health-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: trimmed, healthProfileId }),
        });
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
          messages?: HealthChatMessageView[];
        } | null;
        if (!response.ok) {
          toast.error(payload?.error ?? "Falha no assistente.");
          setText(trimmed);
          return;
        }
        if (payload?.messages) setMessages(payload.messages);
      } catch {
        toast.error("Não foi possível enviar a mensagem.");
        setText(trimmed);
      }
    });
  }

  const chatBody = (
    <>
      <div
        className={cn(
          "flex-1 space-y-3 overflow-y-auto",
          embedded ? "max-h-[22rem] px-0 py-0" : "px-4 py-4 sm:px-5",
        )}
      >
        {loading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : messages.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Ex.: “o que eu preciso lembrar da última consulta?” Se quiser
            referências, diga “mostre as fontes”.
          </p>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              className={cn(
                "max-w-[92%] space-y-2 rounded-lg px-3 py-2 text-sm leading-relaxed",
                message.role === "user"
                  ? "ml-auto bg-primary text-primary-foreground"
                  : "bg-muted text-foreground",
              )}
            >
              <p className="whitespace-pre-wrap">{message.content}</p>
              {message.role === "assistant" &&
              message.urgency === "urgent_care_advice" ? (
                <p className="rounded-md border border-destructive/30 bg-destructive/10 px-2 py-1.5 text-xs text-foreground">
                  Sinais de urgência possíveis — se estiver grave, procure
                  emergência agora.
                </p>
              ) : null}
              {message.role === "assistant" &&
              message.professionalSuggestions &&
              message.professionalSuggestions.length > 0 ? (
                <div className="space-y-2 border-t border-border/60 pt-2">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Profissionais sugeridos (vitrine)
                  </p>
                  {message.professionalSuggestions.map((pro) => (
                    <div
                      key={pro.profileId}
                      className="rounded-lg border border-border bg-background/80 px-2.5 py-2"
                    >
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Stethoscope className="h-3.5 w-3.5 text-primary" aria-hidden />
                        {pro.name}
                        {pro.specialty ? (
                          <span className="font-normal text-muted-foreground">
                            · {pro.specialty}
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                        {pro.reason}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {pro.nextSlotId ? (
                          <Link
                            href={`/reservar?slot=${encodeURIComponent(pro.nextSlotId)}`}
                            className="inline-flex min-h-[2.25rem] items-center rounded-md bg-primary px-2.5 text-[11px] font-medium text-primary-foreground"
                          >
                            Ver horário
                          </Link>
                        ) : null}
                        <Link
                          href="/vitrine"
                          className="inline-flex min-h-[2.25rem] items-center rounded-md border border-border px-2.5 text-[11px] font-medium text-foreground"
                        >
                          Abrir vitrine
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
              {message.role === "assistant" &&
              message.showCitations &&
              message.citations &&
              message.citations.length > 0 ? (
                <ul className="space-y-1.5 border-t border-border/60 pt-2">
                  <li className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Fontes
                  </li>
                  {message.citations.map((citation) => (
                    <li key={citation.id}>
                      <a
                        href={citation.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-start gap-1.5 text-xs text-primary underline-offset-2 hover:underline"
                      >
                        <ExternalLink
                          className="mt-0.5 h-3 w-3 shrink-0"
                          aria-hidden
                        />
                        <span>
                          [{citation.source}] {citation.title}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))
        )}
        {isPending ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Pensando com a memória do seu mapa…
          </p>
        ) : null}
        <div ref={bottomRef} />
      </div>

      <form
        className={cn(
          "flex gap-2 border-t border-border",
          embedded ? "pt-3" : "p-3 sm:p-4",
        )}
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <label htmlFor="b2c-health-chat-input" className="sr-only">
          Mensagem ao assistente clínico
        </label>
        <input
          id="b2c-health-chat-input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={`Pergunte sobre a saúde de ${profileName}…`}
          disabled={isPending}
          className="h-11 min-touch flex-1 rounded-md border border-input bg-background px-3 text-sm"
        />
        <Button
          type="submit"
          disabled={isPending || !text.trim()}
          className="min-h-[2.75rem] min-w-[2.75rem] px-3"
          aria-label="Enviar"
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Send className="h-4 w-4" aria-hidden />
          )}
        </Button>
      </form>
    </>
  );

  if (embedded) {
    return (
      <div id="assessor-clinico" className="flex min-h-[20rem] flex-col">
        {chatBody}
      </div>
    );
  }

  return (
    <section
      id="assessor-clinico"
      className="clinical-grouped flex min-h-[24rem] flex-col rounded-xl border border-border bg-card shadow-[var(--shadow-elevation-2)]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Assistente clínico de {profileName}
          </h2>
          <p className="text-sm text-muted-foreground">
            Memória do mapa + IA. Fontes científicas só se você pedir.
          </p>
        </div>
        {onClose ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="min-h-[2.75rem] min-w-[2.75rem] shrink-0"
            aria-label="Fechar assistente"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden />
          </Button>
        ) : null}
      </div>
      {chatBody}
    </section>
  );
}
