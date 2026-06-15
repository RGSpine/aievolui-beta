"use client";

import { useCallback, useEffect, useRef, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, MessagesSquare } from "lucide-react";
import { toast } from "sonner";
import { ProFeatureGate } from "@/components/ProFeatureGate";
import { PatientChatSidebar } from "@/components/dashboard/clinical-chat/PatientChatSidebar";
import { PatientChatThread } from "@/components/dashboard/clinical-chat/PatientChatThread";
import { PatientChatInput } from "@/components/dashboard/clinical-chat/PatientChatInput";
import { getMyPlanLimits } from "@/app/actions/billing";
import { ensureUniqueCitationIds } from "@/lib/clinical-chat/citations";
import {
  getClinicalChatSession,
  listClinicalChatPatients,
  fetchClinicalChatEvidenceQuota,
  type ClinicalChatCitation,
  type ClinicalChatEvidenceQuotaItem,
  type ClinicalChatMessageItem,
  type ClinicalChatPatientItem,
} from "@/app/actions/clinical-chat";
import { fileExtensionForAudioBlob } from "@/lib/audio-recording-mime";
import { maxAudioSecondsFromLimit } from "@/lib/plan-limits";

export default function ClinicalChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-green-600" aria-label="Carregando" />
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
    setMessages(
      res.messages.map((m) => ({
        ...m,
        createdAt: new Date(m.createdAt),
      })),
    );
  }, []);

  useEffect(() => {
    if (deepLinkHandled.current || !allowed || patientsLoading || !deepLinkPatientId) {
      return;
    }
    const exists = patients.some((p) => p.id === deepLinkPatientId);
    if (exists) {
      deepLinkHandled.current = true;
      setSelectedPatientId(deepLinkPatientId);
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
    void loadSession(id);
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
        <Loader2 className="h-8 w-8 animate-spin text-green-600" aria-label="Carregando" />
      </div>
    );
  }

  return (
    <ProFeatureGate
      allowed={allowed}
      title="Chat clínico por paciente"
      description="Converse com IA sobre o histórico real de cada paciente, usando as evoluções do prontuário."
      upsellMessage="Disponível no plano PRO. Faça upgrade para discutir casos com contexto completo das evoluções."
    >
      <div className="flex h-[calc(100dvh-3.5rem)] min-h-[480px] flex-col overflow-hidden bg-slate-100/80 text-slate-900 dark:bg-slate-950 dark:text-slate-100 md:flex-row">
        <PatientChatSidebar
          patients={patients}
          selectedPatientId={selectedPatientId}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSelectPatient={handleSelectPatient}
          loading={patientsLoading}
        />

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          {!selectedPatientId ? (
            <div className="flex flex-1 flex-col items-center justify-center bg-gradient-to-b from-white via-slate-50/50 to-white px-6 text-center dark:from-slate-950 dark:via-slate-900/50 dark:to-slate-950">
              <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-green-700 shadow-lg shadow-emerald-500/25">
                <MessagesSquare className="h-8 w-8 text-white" aria-hidden />
              </div>
              <p className="text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100">
                Por onde começamos?
              </p>
              <p className="mt-4 max-w-md text-base font-semibold leading-relaxed text-slate-700 dark:text-slate-200">
                Selecione um paciente na lista para conversar sobre o caso com base nas
                evoluções, com referências quando relevante.
              </p>
            </div>
          ) : sessionLoading ? (
            <div className="flex flex-1 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-green-600" aria-label="Carregando conversa" />
            </div>
          ) : (
            <>
              <PatientChatThread
                patientName={patientName}
                evolutionCount={evolutionCount}
                messages={messages}
                thinking={sending}
              />
              <PatientChatInput
                disabled={sessionLoading}
                sending={sending}
                maxAudioSeconds={maxAudioSeconds}
                evidenceQuota={evidenceQuota}
                onSend={handleSend}
              />
            </>
          )}
        </main>
      </div>
    </ProFeatureGate>
  );
}
