"use client";

import { useEffect, useRef } from "react";
import { Bot, FileText, MessageSquarePlus, Sparkles, User, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { ClinicalChatMessageItem } from "@/app/actions/clinical-chat";
import { ChatCitationsList } from "@/components/dashboard/clinical-chat/ChatCitationsList";
import { ChatAssistantMarkdown } from "@/components/dashboard/clinical-chat/ChatAssistantMarkdown";

type PatientChatThreadProps = {
  patientName: string;
  evolutionCount: number;
  messages: ClinicalChatMessageItem[];
  thinking?: boolean;
  onOpenPatients?: () => void;
  onNewConversation?: () => void;
  clearing?: boolean;
};

function formatMessageTime(date: Date): string {
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function patientInitial(name: string): string {
  const t = name.trim();
  return t ? t[0]!.toUpperCase() : "?";
}

export function PatientChatThread({
  patientName,
  evolutionCount,
  messages,
  thinking = false,
  onOpenPatients,
  onNewConversation,
  clearing = false,
}: PatientChatThreadProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, thinking]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-gradient-to-b from-slate-50/80 via-white to-slate-50/50 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900/80">
      <header className="shrink-0 border-b border-slate-200/80 bg-white/80 px-3 py-3 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/80 sm:px-4 sm:py-3.5">
        <div className="mx-auto flex max-w-3xl items-center gap-2 sm:gap-3">
          {onOpenPatients ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-lg md:hidden"
              onClick={onOpenPatients}
              aria-label="Abrir lista de pacientes"
            >
              <Users className="h-4 w-4" />
            </Button>
          ) : null}
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-green-700 text-sm font-bold text-white shadow-sm"
            aria-hidden
          >
            {patientInitial(patientName)}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              {patientName}
            </h2>
            <p className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
              <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {evolutionCount}{" "}
              {evolutionCount === 1 ? "evolução" : "evoluções"} no prontuário
            </p>
          </div>
          {onNewConversation && messages.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 gap-1.5 rounded-lg text-xs sm:text-sm"
              onClick={onNewConversation}
              disabled={clearing || thinking}
              aria-label="Iniciar nova conversa"
            >
              <MessageSquarePlus className="h-4 w-4 shrink-0" aria-hidden />
              <span className="hidden sm:inline">Nova conversa</span>
            </Button>
          ) : null}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
        {messages.length === 0 && !thinking ? (
          <div className="mx-auto flex h-full min-h-[220px] max-w-lg flex-col items-center justify-center text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-100 to-green-50 shadow-inner dark:from-emerald-950/60 dark:to-slate-900">
              <Sparkles className="h-7 w-7 text-emerald-600 dark:text-emerald-400" aria-hidden />
            </div>
            <p className="text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100">
              Por onde começamos?
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Pergunte sobre o histórico, a evolução do caso ou o que diz a evidência científica.
              A IA cruza o prontuário com referências quando relevante.
            </p>
          </div>
        ) : (
          <ul className="mx-auto flex max-w-3xl flex-col gap-6">
            {messages.map((m) => {
              const isUser = m.role === "user";
              return (
                <li
                  key={m.id}
                  className={cn("flex gap-3", isUser ? "flex-row-reverse" : "flex-row")}
                >
                  <div
                    className={cn(
                      "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-2 ring-white dark:ring-slate-950",
                      isUser
                        ? "bg-gradient-to-br from-slate-700 to-slate-900 shadow-md"
                        : "bg-gradient-to-br from-emerald-500 to-green-700 shadow-md shadow-emerald-500/20",
                    )}
                    aria-hidden
                  >
                    {isUser ? (
                      <User className="h-4 w-4 text-white" />
                    ) : (
                      <Bot className="h-4 w-4 text-white" />
                    )}
                  </div>
                  <div
                    className={cn(
                      "max-w-[88%] rounded-2xl px-4 py-3.5 shadow-sm",
                      isUser
                        ? "rounded-tr-md bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-slate-900/15 dark:from-slate-200 dark:to-slate-100 dark:text-slate-900"
                        : "rounded-tl-md border border-slate-200/90 bg-white dark:border-slate-700/80 dark:bg-slate-900/90",
                    )}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap text-[0.9375rem] leading-relaxed">
                        {m.content}
                      </p>
                    ) : (
                      <ChatAssistantMarkdown content={m.content} />
                    )}
                    {!isUser && m.citations && m.citations.length > 0 ? (
                      <ChatCitationsList citations={m.citations} />
                    ) : null}
                    <time
                      className={cn(
                        "mt-2.5 block text-[11px] font-medium uppercase tracking-wide opacity-50",
                        isUser ? "text-right text-white" : "text-left text-slate-500",
                      )}
                      dateTime={m.createdAt.toISOString()}
                    >
                      {formatMessageTime(m.createdAt)}
                    </time>
                  </div>
                </li>
              );
            })}
            {thinking ? (
              <li className="flex gap-3">
                <div
                  className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-green-700 shadow-md ring-2 ring-white dark:ring-slate-950"
                  aria-hidden
                >
                  <Bot className="h-4 w-4 animate-pulse text-white" />
                </div>
                <div className="rounded-2xl rounded-tl-md border border-emerald-200/60 bg-white px-4 py-3.5 shadow-sm dark:border-emerald-900/40 dark:bg-slate-900/90">
                  <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                    <span className="flex gap-1" aria-hidden>
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-500 [animation-delay:0ms]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-500 [animation-delay:150ms]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-500 [animation-delay:300ms]" />
                    </span>
                    Analisando prontuário e buscando evidências…
                  </div>
                </div>
              </li>
            ) : null}
            <div ref={bottomRef} />
          </ul>
        )}
      </div>
    </div>
  );
}
