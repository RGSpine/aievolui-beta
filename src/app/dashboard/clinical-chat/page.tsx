"use client";

import { useCallback, useEffect, useRef, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, MessagesSquare, Search, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PremiumFeatureUpsellScreen } from "@/components/premium/PremiumFeatureUpsellScreen";
import { PREMIUM_FEATURES } from "@/lib/premium-feature-upsell";
import { PatientChatSidebar } from "@/components/dashboard/clinical-chat/PatientChatSidebar";
import { PatientChatThread } from "@/components/dashboard/clinical-chat/PatientChatThread";
import { PatientChatInput } from "@/components/dashboard/clinical-chat/PatientChatInput";
import { EsterBrandName } from "@/components/dashboard/clinical-chat/EsterBrandName";
import {
  ClinicalRecommendationsPanel,
  type ClinicalRecommendationsPayload,
} from "@/components/dashboard/clinical-chat/ClinicalRecommendationsPanel";
import { ClinicalRecommendationsTrigger } from "@/components/dashboard/clinical-chat/ClinicalRecommendationsTrigger";
import { getMyPlanLimits } from "@/app/actions/billing";
import { ensureUniqueCitationIds } from "@/lib/clinical-chat/citations";
import {
  getClinicalChatSession,
  listClinicalChatPatients,
  fetchClinicalChatEvidenceQuota,
  clearClinicalChatSession,
  type ClinicalChatCitation,
  type ClinicalChatEvidenceQuotaItem,
  type ClinicalChatMessageItem,
  type ClinicalChatPatientItem,
  type ClinicalChatSessionMeta,
} from "@/app/actions/clinical-chat";
import { fileExtensionForAudioBlob } from "@/lib/audio-recording-mime";
import { maxAudioSecondsFromLimit } from "@/lib/plan-limits";
import {
  CHAT_HISTORY_MESSAGES,
  CHAT_RETENTION_MONTHS,
  CHAT_STORED_MESSAGES_MAX,
} from "@/lib/clinical-chat/constants";

export default function ClinicalChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-success" aria-label="Carregando" />
        </div>
      }
    >
      <ClinicalChatContent />
    </Suspense>
  );
}

function ClinicalChatContent() {
  const searchParams = useSearchParams();
  const deepLinkPatientId = searchParams.get("patientId");
  const deepLinkHandled = useRef(false);

  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [maxAudioSeconds, setMaxAudioSeconds] = useState(180);

  const [patients, setPatients] = useState<ClinicalChatPatientItem[]>([]);
  const [patientsLoading, setPatientsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [patientName, setPatientName] = useState("");
  const [evolutionCount, setEvolutionCount] = useState(0);
  const [messages, setMessages] = useState<ClinicalChatMessageItem[]>([]);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [evidenceQuota, setEvidenceQuota] = useState<ClinicalChatEvidenceQuotaItem | null>(null);
  const [sessionMeta, setSessionMeta] = useState<ClinicalChatSessionMeta | null>(null);
  const [clearing, setClearing] = useState(false);
  /** Mobile: lista fechada por padrão; abre só ao tocar em buscar/escolher paciente. */
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [recommendationsOpen, setRecommendationsOpen] = useState(false);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);
  const [recommendationsRefreshing, setRecommendationsRefreshing] = useState(false);
  const [recommendations, setRecommendations] = useState<ClinicalRecommendationsPayload | null>(
    null,
  );
  const [recommendationsError, setRecommendationsError] = useState<string | null>(null);

  const sidebarProps = {
    patients,
    selectedPatientId,
    searchQuery,
    onSearchChange: setSearchQuery,
    loading: patientsLoading,
  } as const;

  const loadEvidenceQuota = useCallback(async () => {
    const res = await fetchClinicalChatEvidenceQuota();
    if (res.success) setEvidenceQuota(res.quota);
  }, []);

  useEffect(() => {
    void getMyPlanLimits().then((r) => {
      if (r.success) {
        setAllowed(r.canUsePatientClinicalChat === true);
        if (r.limits) {
          setMaxAudioSeconds(maxAudioSecondsFromLimit(r.limits.maxAudioMinutes));
        }
      } else {
        setAllowed(false);
      }
    });
  }, []);

  useEffect(() => {
    if (allowed) void loadEvidenceQuota();
  }, [allowed, loadEvidenceQuota]);

  const loadPatients = useCallback(async () => {
    setPatientsLoading(true);
    const res = await listClinicalChatPatients();
    setPatientsLoading(false);
    if (!res.success) {
      if (allowed) toast.error(res.error ?? "Erro ao carregar pacientes.");
      return;
    }
    setPatients(res.patients);
  }, [allowed]);

  useEffect(() => {
    if (allowed) void loadPatients();
  }, [allowed, loadPatients]);

  const loadSession = useCallback(async (patientId: string) => {
    setSessionLoading(true);
    const res = await getClinicalChatSession(patientId);
    setSessionLoading(false);
    if (!res.success) {
      toast.error(res.error ?? "Erro ao carregar conversa.");
      return;
    }
    setPatientName(res.patient.name);
    setEvolutionCount(res.patient.evolutionCount);
    setSessionMeta(res.meta);
    setMessages(
      res.messages.map((m) => ({
        ...m,
        createdAt: new Date(m.createdAt),
      })),
    );
  }, []);

  const loadRecommendations = useCallback(
    async (options?: { refresh?: boolean; showErrors?: boolean }) => {
      const refresh = options?.refresh ?? false;
      const showErrors = options?.showErrors ?? true;

      if (refresh) {
        setRecommendationsRefreshing(true);
      } else {
        setRecommendationsLoading(true);
      }
      if (showErrors) {
        setRecommendationsError(null);
      }

      try {
        const url = refresh
          ? "/api/clinical-chat/recommendations?refresh=true"
          : "/api/clinical-chat/recommendations";
        const res = await fetch(url);
        const data = (await res.json()) as {
          success?: boolean;
          error?: string;
          recommendations?: ClinicalRecommendationsPayload;
        };

        if (!res.ok || !data.success || !data.recommendations) {
          setRecommendations(null);
          if (showErrors) {
            setRecommendationsError(data.error ?? "Não foi possível carregar indicações.");
          }
          return;
        }

        setRecommendations(data.recommendations);
        setRecommendationsError(null);
      } catch {
        setRecommendations(null);
        if (showErrors) {
          setRecommendationsError("Erro de rede ao carregar indicações.");
        }
      } finally {
        setRecommendationsLoading(false);
        setRecommendationsRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (allowed) void loadRecommendations({ showErrors: false });
  }, [allowed, loadRecommendations]);

  const handleOpenRecommendations = useCallback(() => {
    setRecommendationsOpen(true);
    if (!recommendations && !recommendationsLoading) {
      void loadRecommendations({ showErrors: true });
    }
  }, [loadRecommendations, recommendations, recommendationsLoading]);

  useEffect(() => {
    if (deepLinkHandled.current || !allowed || patientsLoading || !deepLinkPatientId) {
      return;
    }
    const exists = patients.some((p) => p.id === deepLinkPatientId);
    if (exists) {
      deepLinkHandled.current = true;
      setSelectedPatientId(deepLinkPatientId);
      setSidebarOpen(false);
      void loadSession(deepLinkPatientId);
    } else if (!patientsLoading) {
      deepLinkHandled.current = true;
      toast.error(
        "Paciente não disponível no chat (sem evoluções registradas ou não encontrado).",
      );
    }
  }, [allowed, patientsLoading, patients, deepLinkPatientId, loadSession]);

  const handleSelectPatient = (id: string) => {
    setSelectedPatientId(id);
    setSidebarOpen(false);
    void loadSession(id);
  };

  const handleNewConversation = async () => {
    if (!selectedPatientId || clearing || sending) return;
    const confirmed = window.confirm(
      "Iniciar nova conversa? O histórico deste paciente será apagado e não poderá ser recuperado.",
    );
    if (!confirmed) return;

    setClearing(true);
    const res = await clearClinicalChatSession(selectedPatientId);
    setClearing(false);

    if (!res.success) {
      toast.error(res.error ?? "Não foi possível iniciar nova conversa.");
      return;
    }

    setMessages([]);
    setSessionMeta((prev) =>
      prev
        ? { ...prev, messageCount: 0 }
        : {
            aiContextMessageLimit: CHAT_HISTORY_MESSAGES,
            storedMessageLimit: CHAT_STORED_MESSAGES_MAX,
            retentionMonths: CHAT_RETENTION_MONTHS,
            messageCount: 0,
          },
    );
    toast.success("Nova conversa iniciada.");
  };

  const handleSend = async (payload: {
    text: string;
    audioBlob?: Blob;
    audioDurationSec?: number;
  }) => {
    if (!selectedPatientId || sending) return;

    const optimisticUserMsg: ClinicalChatMessageItem = {
      id: `temp-${Date.now()}`,
      role: "user",
      content: payload.text || "(mensagem de áudio)",
      createdAt: new Date(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setSending(true);

    try {
      const fd = new FormData();
      fd.append("patientId", selectedPatientId);
      if (payload.text) fd.append("text", payload.text);
      if (payload.audioBlob) {
        const mime = payload.audioBlob.type || "audio/webm";
        const ext = fileExtensionForAudioBlob(mime);
        fd.append("audio", new File([payload.audioBlob], `pergunta.${ext}`, { type: mime }));
        if (payload.audioDurationSec != null) {
          fd.append("audioDurationSec", String(payload.audioDurationSec));
        }
      }

      const res = await fetch("/api/clinical-chat", { method: "POST", body: fd });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        assistantMessage?: string;
        transcript?: string | null;
        citations?: ClinicalChatCitation[];
        evidenceQuotaExceeded?: boolean;
        examAnalysisUsed?: boolean;
        evidenceQuota?: ClinicalChatEvidenceQuotaItem;
      };

      if (!res.ok || !data.success || !data.assistantMessage) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
        toast.error(data.error ?? "Não foi possível obter resposta.");
        return;
      }

      if (data.evidenceQuota) {
        setEvidenceQuota(data.evidenceQuota);
      } else {
        void loadEvidenceQuota();
      }

      if (data.evidenceQuotaExceeded) {
        toast.info(
          "Limite mensal de buscas de evidência atingido. A resposta usou apenas o prontuário.",
        );
      }

      if (data.examAnalysisUsed) {
        toast.success("Exame analisado — o laudo foi lido nesta mensagem.");
      }

      const userContent =
        payload.text ||
        (data.transcript?.trim() ? data.transcript.trim() : "(mensagem de áudio)");

      setMessages((prev) => {
        const withoutTemp = prev.filter((m) => m.id !== optimisticUserMsg.id);
        return [
          ...withoutTemp,
          {
            id: `user-${Date.now()}`,
            role: "user" as const,
            content: userContent,
            createdAt: new Date(),
          },
          {
            id: `assistant-${Date.now()}`,
            role: "assistant" as const,
            content: data.assistantMessage!,
            createdAt: new Date(),
            citations: data.citations?.length
              ? ensureUniqueCitationIds(data.citations)
              : undefined,
          },
        ];
      });
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id));
      toast.error("Erro de rede. Tente novamente.");
    } finally {
      setSending(false);
    }
  };

  if (allowed === null) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-success" aria-label="Carregando" />
      </div>
    );
  }

  if (!allowed) {
    return (
      <PremiumFeatureUpsellScreen feature={PREMIUM_FEATURES["clinical-chat"]} featureId="clinical-chat" />
    );
  }

  return (
    <div className="relative flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col overflow-hidden bg-muted/80 text-foreground  md:flex-row">
        <ClinicalRecommendationsPanel
          open={recommendationsOpen}
          onClose={() => setRecommendationsOpen(false)}
          loading={recommendationsLoading}
          refreshing={recommendationsRefreshing}
          data={recommendations}
          error={recommendationsError}
          onRefresh={() => void loadRecommendations({ refresh: true, showErrors: true })}
        />

        {/* Desktop: coluna fixa */}
        <div className="hidden h-full min-h-0 shrink-0 md:flex md:w-72 lg:w-80">
          <PatientChatSidebar {...sidebarProps} onSelectPatient={handleSelectPatient} />
        </div>

        {/* Mobile: lista de pacientes — só quando o user abre busca/escolher */}
        {sidebarOpen ? (
          <>
            <button
              type="button"
              className="fixed inset-0 z-40 bg-background/30 backdrop-blur-[1px] dark:bg-black/50 md:hidden"
              aria-label="Fechar lista de pacientes"
              onClick={() => setSidebarOpen(false)}
            />
            <div
              className={cn(
                "fixed z-50 flex min-h-0 flex-col shadow-2xl md:hidden",
                "top-[calc(3.5rem+env(safe-area-inset-top,0px))]",
                "bottom-[max(0.75rem,env(safe-area-inset-bottom))]",
                "left-3 w-[min(calc(100vw-1.5rem),20rem)]",
                "overflow-hidden rounded-xl border border-border bg-muted",
              )}
              role="dialog"
              aria-modal="true"
              aria-label="Lista de pacientes"
            >
              <PatientChatSidebar
                {...sidebarProps}
                onSelectPatient={handleSelectPatient}
                onClose={() => setSidebarOpen(false)}
                className="h-full w-full border-0 bg-transparent dark:bg-transparent"
              />
            </div>
          </>
        ) : null}

        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          {!selectedPatientId ? (
            <ClinicalRecommendationsTrigger
              variant="floating"
              className="absolute right-4 top-3 z-20"
              onClick={handleOpenRecommendations}
            />
          ) : null}
          {!selectedPatientId ? (
            <div className="relative flex flex-1 flex-col items-center justify-center bg-gradient-to-b from-card via-muted/50 to-card px-6 text-center dark:from-background dark:via-card/50 dark:to-background">
              <ClinicalRecommendationsTrigger
                variant="header"
                className="absolute right-4 top-4 md:hidden"
                onClick={handleOpenRecommendations}
              />
              <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-clinical to-success shadow-lg shadow-clinical/25">
                <MessagesSquare className="h-8 w-8" aria-hidden />
              </div>
              <p className="text-2xl font-semibold tracking-tight text-foreground ">
                Por onde começamos?
              </p>
              <p className="mt-4 max-w-md text-base font-semibold leading-relaxed text-foreground/90 dark:text-foreground/90">
                Selecione um paciente na lista para conversar com a{" "}
                <EsterBrandName className="text-base" /> sobre o caso com base nas evoluções,
                exames e medicamentos registrados, com referências quando relevante.
              </p>
              <button
                type="button"
                className="mt-6 flex w-full max-w-sm items-center gap-2 rounded-xl border border-border bg-card px-3 py-3 text-left text-sm text-muted-foreground shadow-sm transition-[box-shadow,transform] hover:border-primary/40 hover:shadow-md active:scale-[0.99] md:hidden"
                onClick={() => setSidebarOpen(true)}
                aria-label="Abrir busca de pacientes"
              >
                <Search className="h-4 w-4 shrink-0 text-clinical" aria-hidden />
                <span className="flex-1">Buscar paciente…</span>
                <Users className="h-4 w-4 shrink-0 opacity-60" aria-hidden />
              </button>
              <p className="mt-6 hidden text-sm text-muted-foreground md:block">
                Use a lista à esquerda para escolher um paciente.
              </p>
            </div>
          ) : sessionLoading ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-success" aria-label="Carregando conversa" />
            </div>
          ) : (
            <>
              <PatientChatThread
                patientName={patientName}
                evolutionCount={evolutionCount}
                messages={messages}
                thinking={sending}
                onOpenPatients={() => setSidebarOpen(true)}
                onOpenRecommendations={handleOpenRecommendations}
                onNewConversation={handleNewConversation}
                clearing={clearing}
              />
              <PatientChatInput
                disabled={sessionLoading}
                sending={sending}
                maxAudioSeconds={maxAudioSeconds}
                evidenceQuota={evidenceQuota}
                sessionMeta={sessionMeta}
                onSend={handleSend}
              />
            </>
          )}
        </main>
      </div>
  );
}
