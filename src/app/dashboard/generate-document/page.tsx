"use client";

import { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  FileText,
  Loader2,
  MessageCircle,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { getMyPatients } from "@/app/actions/patient";
import { getMyProfile } from "@/app/actions/profile";
import { getMyPlanLimits } from "@/app/actions/billing";
import {
  generateClinicalDocument,
  getDocumentGenerationQuota,
  listUserDocumentTemplates,
  uploadUserDocumentTemplate,
  deleteUserDocumentTemplate,
  reviseClinicalDocumentDraft,
  extractClinicalSummaryFromPatientEvolutions,
  type UserTemplateSummary,
} from "@/app/actions/generated-documents";
import { EvolutionEnrichmentTools } from "@/components/dashboard/EvolutionEnrichmentTools";
import {
  CLINICAL_DOCUMENT_TYPE_KEYS,
  CLINICAL_DOCUMENT_TYPE_LABELS,
  type ClinicalDocumentTypeKey,
} from "@/lib/clinical-document-types";
import { formatAiProviderErrorForUser } from "@/lib/ai-provider-user-message";
import { FREE_AI_DOCUMENTS_PER_MONTH } from "@/lib/plan-limits";
import { PlanLimitUpgradeModal } from "@/components/PlanLimitUpgradeModal";
import type { PlanLimitKind } from "@/lib/plan-limit-upgrade";
import type { PlanType } from "@/lib/plan-limits";
import {
  fileExtensionForAudioBlob,
  getSupportedRecorderMimeOptions,
} from "@/lib/audio-recording-mime";
import { pollEvolutionJobUntilDone } from "@/lib/evolution-async-client";
import { uploadEvolutionAudioBlob } from "@/lib/uploads/direct-upload-client";
import {
  dismissAllEvolutionUploadToasts,
  evolutionUploadToastDismiss,
  evolutionUploadToastProgress,
  evolutionUploadToastStart,
  EVOLUTION_UPLOAD_TOAST_ADDITIONAL,
} from "@/lib/evolution-upload-toast";

type DocumentExamSlot = {
  key: string;
  file: File;
  displayName: string;
};

function newDocumentExamSlotKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

const AI_EVOLUI_PUBLIC_SITE = "https://www.aievolui.com.br";

/**
 * Texto pré-preenchido para `wa.me` — marca AI.Evolui.
 * `documentLink` deve ser o URL de partilha (`/api/document-share?…`) quando existir, senão o URL público do Storage.
 */
function formatWhatsAppDocumentShareMessage(
  fileName: string,
  documentLink: string
): string {
  const displayTitle = fileName.replace(/_/g, " ").trim();
  const envUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim();
  const site =
    envUrl.length > 0 && !/^https?:\/\/localhost(?::\d+)?$/i.test(envUrl)
      ? envUrl.replace(/\/$/, "")
      : AI_EVOLUI_PUBLIC_SITE;

  return [
    "AI.Evolui — documento clínico",
    "",
    "Olá! Segue o PDF gerado na plataforma AI.Evolui.",
    "",
    `Título: ${displayTitle}`,
    "",
    "Abrir ou descarregar o documento:",
    documentLink,
    "",
    `Saiba mais: ${site}`,
    "",
    "— AI.Evolui",
  ].join("\n");
}

const PROFESSION_COUNCIL_MAP: Record<string, string> = {
  "Cirurgião-Dentista": "CRO",
  Enfermeiro: "COREN",
  Fisioterapeuta: "CREFITO",
  Fonoaudiólogo: "CREFONO",
  Médico: "CRM",
  Nutricionista: "CRN",
  "Profissional de Educação Física": "CREF",
  Psicólogo: "CRP",
  "Terapeuta Ocupacional": "CREFITO",
  Veterinário: "CRMV",
};
const PROFESSIONS = Object.keys(PROFESSION_COUNCIL_MAP);

export default function GenerateDocumentPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
          <Loader2 className="h-10 w-10 animate-spin text-teal-500" />
        </div>
      }
    >
      <GenerateDocumentContent />
    </Suspense>
  );
}

function GenerateDocumentContent() {
  const searchParams = useSearchParams();
  const patientIdFromUrl = searchParams.get("patientId");
  const [loading, setLoading] = useState(true);
  const [patients, setPatients] = useState<{ id: string; name: string }[]>([]);
  const [patientId, setPatientId] = useState("");
  const [documentType, setDocumentType] =
    useState<ClinicalDocumentTypeKey>("PEDIDO_EXAMES");
  const [destinationEmail, setDestinationEmail] = useState("");
  const [transcription, setTranscription] = useState("");
  const [professionalData, setProfessionalData] = useState({
    nome: "",
    profissao: "",
    conselho: "",
    numeroConselho: "",
    officeAddress: "",
    phone: "",
    email: "",
  });
  const [councilNumberLabel, setCouncilNumberLabel] = useState("Ex: 123456-F");
  const [logo, setLogo] = useState<string | null>(null);
  const [quota, setQuota] = useState<{
    used: number;
    limit: number | null;
    unlimited: boolean;
  } | null>(null);
  const [currentPlan, setCurrentPlan] = useState<PlanType>("FREE");
  const [upgradeLimitKind, setUpgradeLimitKind] = useState<PlanLimitKind | null>(
    null,
  );

  const [templates, setTemplates] = useState<UserTemplateSummary[]>([]);
  const [templateLabel, setTemplateLabel] = useState("");
  const [templateUploading, setTemplateUploading] = useState(false);
  const templateFileRef = useRef<HTMLInputElement>(null);

  const [isAddingAudio, setIsAddingAudio] = useState(false);
  const [isProcessingAdditional, setIsProcessingAdditional] = useState(false);
  const [isRevisingWithAI, setIsRevisingWithAI] = useState(false);
  const [isExtractingClinicalSummary, setIsExtractingClinicalSummary] =
    useState(false);
  const [documentExamSlots, setDocumentExamSlots] = useState<DocumentExamSlot[]>(
    []
  );
  /** STARTER+ pode usar visão no merge de rascunho (anexos); FREE não. */
  const [mergeVisionAllowed, setMergeVisionAllowed] = useState(true);
  const [attachFileInputKey, setAttachFileInputKey] = useState(0);
  const documentExamSlotsRef = useRef<DocumentExamSlot[]>([]);
  documentExamSlotsRef.current = documentExamSlots;
  const [additionalRawTranscription, setAdditionalRawTranscription] =
    useState("");
  const additionalFinalTranscriptRef = useRef("");
  const [additionalAudioRecorder, setAdditionalAudioRecorder] =
    useState<MediaRecorder | null>(null);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const maxAudioSecondsRef = useRef(5 * 60);
  const [maxAudioSeconds, setMaxAudioSeconds] = useState(5 * 60);
  const recordingSecondsRef = useRef(0);
  const [additionalRecordingDisplaySec, setAdditionalRecordingDisplaySec] =
    useState(0);
  const lastAdditionalRecordingDurationSecRef = useRef(0);
  const discardAdditionalRecordingRef = useRef(false);
  const [additionalRecordingPaused, setAdditionalRecordingPaused] =
    useState(false);

  const [generating, setGenerating] = useState(false);
  const [done, setDone] = useState<{
    publicUrl: string;
    fileName: string;
    emailSent: boolean;
    shareUrl?: string;
  } | null>(null);

  useEffect(() => {
    switch (professionalData.profissao) {
      case "Cirurgião-Dentista":
        setCouncilNumberLabel("CRO (ex: 12345/SP)");
        break;
      case "Profissional de Educação Física":
        setCouncilNumberLabel("CREF (ex: 123456-G/SP)");
        break;
      case "Veterinário":
        setCouncilNumberLabel("CRMV (ex: 12345/SP)");
        break;
      default:
        setCouncilNumberLabel("Ex: 123456-F");
    }
  }, [professionalData.profissao]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [patRes, profRes, limRes, qRes, tRes] = await Promise.all([
          getMyPatients(),
          getMyProfile(),
          getMyPlanLimits(),
          getDocumentGenerationQuota(),
          listUserDocumentTemplates(),
        ]);
        if (!mounted) return;
        if (patRes.success && patRes.patients) {
          setPatients(patRes.patients.map((p) => ({ id: p.id, name: p.name })));
        }
        if (profRes.success && profRes.profile) {
          const p = profRes.profile;
          setProfessionalData({
            nome: p.name || "",
            profissao: p.profession || "",
            conselho: p.councilType || "",
            numeroConselho: p.councilNumber || "",
            officeAddress: p.officeAddress || "",
            phone: p.phone || "",
            email: p.email || "",
          });
          if (p.clinicLogoUrl) {
            try {
              const logoRes = await fetch(p.clinicLogoUrl);
              if (logoRes.ok) {
                const blob = await logoRes.blob();
                const reader = new FileReader();
                reader.onloadend = () => {
                  if (mounted) setLogo(reader.result as string);
                };
                reader.readAsDataURL(blob);
              }
            } catch {
              /* logo indisponível */
            }
          }
        }
        if (limRes.success && limRes.limits) {
          const cap = Math.max(30, limRes.limits.maxAudioMinutes * 60);
          maxAudioSecondsRef.current = cap;
          setMaxAudioSeconds(cap);
        }
        if (limRes.success && limRes.plan) {
          setCurrentPlan(limRes.plan);
          setMergeVisionAllowed(limRes.plan !== "FREE");
        }
        if (qRes.success && qRes.usedThisMonth !== undefined) {
          setQuota({
            used: qRes.usedThisMonth,
            limit: qRes.limitThisMonth ?? null,
            unlimited: !!qRes.unlimited,
          });
        }
        if (tRes.success && tRes.templates) {
          setTemplates(tRes.templates);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      dismissAllEvolutionUploadToasts();
    };
  }, []);

  useEffect(() => {
    if (!patientIdFromUrl || patients.length === 0) return;
    if (patients.some((p) => p.id === patientIdFromUrl)) {
      setPatientId(patientIdFromUrl);
    }
  }, [patientIdFromUrl, patients]);

  useEffect(() => {
    if (!isAddingAudio) {
      setAdditionalRecordingPaused(false);
    }
  }, [isAddingAudio]);

  const refreshTemplates = async () => {
    const tRes = await listUserDocumentTemplates();
    if (tRes.success && tRes.templates) setTemplates(tRes.templates);
  };

  const handleProfessionChange = (profissao: string) => {
    setProfessionalData({
      ...professionalData,
      profissao,
      conselho: PROFESSION_COUNCIL_MAP[profissao] || "",
    });
  };

  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => setLogo(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const stopRecordingTimerOnly = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  };

  const clearRecordingTimer = () => {
    stopRecordingTimerOnly();
    recordingSecondsRef.current = 0;
    setAdditionalRecordingDisplaySec(0);
  };

  const processAdditionalAudio = async (audioBlob: Blob) => {
    const uploadLabel = "Enviando áudio…";
    try {
      evolutionUploadToastStart(EVOLUTION_UPLOAD_TOAST_ADDITIONAL, uploadLabel);
      const uploaded = await uploadEvolutionAudioBlob(audioBlob, {
        onProgress: (pct) => {
          evolutionUploadToastProgress(
            EVOLUTION_UPLOAD_TOAST_ADDITIONAL,
            uploadLabel,
            pct,
          );
        },
      });
      evolutionUploadToastDismiss(EVOLUTION_UPLOAD_TOAST_ADDITIONAL);

      const formData = new FormData();
      formData.append("audioStoragePath", uploaded.storagePath);
      formData.append("audioSizeBytes", String(uploaded.sizeBytes));
      formData.append("existingContent", transcription || "");
      formData.append("mergeMode", "true");
      const dur = lastAdditionalRecordingDurationSecRef.current;
      if (dur > 0) {
        formData.append("audioDurationSec", String(dur));
      }
      const response = await fetch("/api/evolution", {
        method: "POST",
        body: formData,
        credentials: "same-origin",
      });

      if (response.status === 202) {
        const queued = await response.json().catch(() => ({}));
        const jobId = typeof queued.jobId === "string" ? queued.jobId : "";
        if (!jobId) {
          throw new Error("Job assíncrono não retornou identificador.");
        }
        toast.info("Áudio longo enviado", {
          description: "Processando em segundo plano. Aguarde alguns instantes.",
        });
        const raw = await pollEvolutionJobUntilDone(jobId);
        const data = raw as Record<string, unknown>;
        const newT =
          (typeof data.technicalTranscription === "string"
            ? data.technicalTranscription
            : "") ||
          (typeof data.transcricao_corrigida === "string"
            ? data.transcricao_corrigida
            : "") ||
          "";
        if (newT) {
          setTranscription((prev) =>
            prev
              ? `${prev}\n\n--- Informações adicionais (áudio) ---\n\n${newT}`
              : newT
          );
        }
        setAdditionalRawTranscription("");
        toast.success("Áudio processado!");
        return;
      }

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || "Erro ao processar áudio");
      }
      const data = await response.json();
      const newT =
        data.technicalTranscription || data.transcricao_corrigida || "";
      if (newT) {
        setTranscription((prev) =>
          prev
            ? `${prev}\n\n--- Informações adicionais (áudio) ---\n\n${newT}`
            : newT
        );
      }
      setAdditionalRawTranscription("");
      toast.success("Áudio processado!");
    } catch (e) {
      console.error(e);
      toast.error(formatAiProviderErrorForUser(e));
    } finally {
      evolutionUploadToastDismiss(EVOLUTION_UPLOAD_TOAST_ADDITIONAL);
      setIsProcessingAdditional(false);
    }
  };

  const startAdditionalRecording = async () => {
    try {
      discardAdditionalRecordingRef.current = false;
      setAdditionalRecordingPaused(false);
      setAdditionalRawTranscription("");
      additionalFinalTranscriptRef.current = "";
      lastAdditionalRecordingDurationSecRef.current = 0;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorderOpts = getSupportedRecorderMimeOptions();
      const recorder = recorderOpts
        ? new MediaRecorder(stream, recorderOpts)
        : new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((t) => t.stop());
        if (discardAdditionalRecordingRef.current) {
          discardAdditionalRecordingRef.current = false;
          setAdditionalAudioRecorder(null);
          setAdditionalRawTranscription("");
          additionalFinalTranscriptRef.current = "";
          setAdditionalRecordingPaused(false);
          setIsAddingAudio(false);
          setIsProcessingAdditional(false);
          return;
        }
        const baseMime =
          (recorder.mimeType && recorder.mimeType.split(";")[0]?.trim()) ||
          (recorderOpts?.mimeType && recorderOpts.mimeType.split(";")[0]?.trim()) ||
          "audio/webm";
        const audioBlob = new Blob(chunks, { type: baseMime || "audio/webm" });
        void processAdditionalAudio(audioBlob);
      };
      recorder.start();
      setAdditionalAudioRecorder(recorder);
      recordingSecondsRef.current = 0;
      setAdditionalRecordingDisplaySec(0);
      recordingTimerRef.current = setInterval(() => {
        recordingSecondsRef.current += 1;
        const elapsed = recordingSecondsRef.current;
        setAdditionalRecordingDisplaySec(elapsed);
        if (elapsed >= maxAudioSecondsRef.current) {
          lastAdditionalRecordingDurationSecRef.current = elapsed;
          recorder.stop();
          clearRecordingTimer();
          setAdditionalRecordingPaused(false);
          setIsAddingAudio(false);
          setIsProcessingAdditional(true);
          toast.warning("Limite de gravação atingido");
        }
      }, 1000);
      setIsAddingAudio(true);
    } catch {
      toast.error("Não foi possível acessar o microfone");
    }
  };

  const stopAdditionalRecording = () => {
    lastAdditionalRecordingDurationSecRef.current = recordingSecondsRef.current;
    setAdditionalRecordingPaused(false);
    clearRecordingTimer();
    if (additionalAudioRecorder) {
      additionalAudioRecorder.stop();
    }
    setIsAddingAudio(false);
    setIsProcessingAdditional(true);
  };

  const pauseAdditionalRecording = () => {
    const rec = additionalAudioRecorder;
    if (!rec || rec.state !== "recording") return;
    if (typeof rec.pause !== "function") {
      toast.error("Pausa não é suportada neste navegador.", {
        description: "Use «Parar gravação» para enviar à IA ou descarte o trecho.",
      });
      return;
    }
    try {
      rec.pause();
    } catch {
      toast.error("Não foi possível pausar a gravação.");
      return;
    }
    stopRecordingTimerOnly();
    setAdditionalRecordingPaused(true);
  };

  const resumeAdditionalRecording = () => {
    const rec = additionalAudioRecorder;
    if (!rec || rec.state !== "paused") {
      setAdditionalRecordingPaused(false);
      return;
    }
    try {
      rec.resume();
    } catch {
      toast.error("Não foi possível retomar a gravação.");
      return;
    }
    recordingTimerRef.current = setInterval(() => {
      recordingSecondsRef.current += 1;
      const elapsed = recordingSecondsRef.current;
      setAdditionalRecordingDisplaySec(elapsed);
      if (elapsed >= maxAudioSecondsRef.current) {
        lastAdditionalRecordingDurationSecRef.current = elapsed;
        rec.stop();
        clearRecordingTimer();
        setAdditionalRecordingPaused(false);
        setIsAddingAudio(false);
        setIsProcessingAdditional(true);
        toast.warning("Limite de gravação atingido");
      }
    }, 1000);
    setAdditionalRecordingPaused(false);
  };

  const discardAdditionalRecording = () => {
    clearRecordingTimer();
    const rec = additionalAudioRecorder;
    if (!rec) {
      setAdditionalRecordingPaused(false);
      setAdditionalRawTranscription("");
      additionalFinalTranscriptRef.current = "";
      setIsAddingAudio(false);
      setIsProcessingAdditional(false);
      return;
    }
    if (rec.state === "inactive") {
      setAdditionalRecordingPaused(false);
      setAdditionalAudioRecorder(null);
      setAdditionalRawTranscription("");
      additionalFinalTranscriptRef.current = "";
      setIsAddingAudio(false);
      setIsProcessingAdditional(false);
      return;
    }
    discardAdditionalRecordingRef.current = true;
    rec.stop();
    toast.info("Gravação interrompida", {
      description: "O áudio adicional foi descartado.",
    });
  };

  const handleAdditionalExamUpload = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = event.target.files;
    if (!files?.length) return;
    const picked = Array.from(files);
    if (picked.length === 0) return;

    if (!mergeVisionAllowed) {
      toast.error(
        "Para anexar ficheiros e a IA interpretar no rascunho do documento é necessário plano STARTER ou PRO."
      );
      event.target.value = "";
      return;
    }

    const uploadOutcome = { rejectedTooMany: false };
    setDocumentExamSlots((prev) => {
      if (prev.length + picked.length > 3) {
        uploadOutcome.rejectedTooMany = true;
        return prev;
      }
      const base = prev.length;
      return [
        ...prev,
        ...picked.map((file, i) => ({
          key: newDocumentExamSlotKey(),
          file,
          displayName:
            file.name?.trim() || `Anexo ${base + i + 1}`,
        })),
      ];
    });

    if (uploadOutcome.rejectedTooMany) {
      toast.error("Máximo 3 ficheiros");
    } else {
      toast.success(
        picked.length === 1
          ? "Ficheiro adicionado à lista"
          : `${picked.length} ficheiros adicionados`,
        {
          description:
            "Confirme o anexo na lista abaixo e toque em «Processar» para a IA incorporar ao texto-base.",
        }
      );
    }

    setAttachFileInputKey((k) => k + 1);
    event.target.value = "";
  };

  const handleRemoveAdditionalExam = (index: number) => {
    setDocumentExamSlots((prev) => prev.filter((_, i) => i !== index));
  };

  const processAdditionalExams = async () => {
    const slotsSnapshot = documentExamSlotsRef.current;
    if (slotsSnapshot.length === 0) {
      toast.error("Nenhum ficheiro");
      return;
    }
    if (!mergeVisionAllowed) {
      toast.error(
        "Para anexar ficheiros e a IA interpretar no rascunho do documento é necessário plano STARTER ou PRO."
      );
      return;
    }
    setIsProcessingAdditional(true);
    try {
      const formData = new FormData();
      slotsSnapshot.forEach((s) => formData.append("examFiles", s.file));
      formData.append("existingContent", transcription || "");
      formData.append("mergeMode", "true");
      const response = await fetch("/api/evolution", {
        method: "POST",
        body: formData,
        credentials: "same-origin",
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || "Erro");
      }
      const data = (await response.json()) as Record<string, unknown>;
      const chunks: string[] = [];
      const seen = new Set<string>();
      for (const key of ["technicalTranscription", "transcricao_corrigida", "examsAnalysis"] as const) {
        const raw = data[key];
        const s = typeof raw === "string" ? raw.trim() : "";
        if (s.length > 0 && !seen.has(s)) {
          seen.add(s);
          chunks.push(s);
        }
      }
      const extra = chunks.join("\n\n");
      if (extra) {
        setTranscription((prev) =>
          prev
            ? `${prev}\n\n--- Exames / anexos ---\n\n${extra}`
            : extra
        );
        toast.success("Ficheiros processados e texto atualizado.");
      } else {
        toast.warning(
          "A resposta da IA não trouxe texto para incorporar. Tente outro ficheiro ou formato."
        );
      }
      setDocumentExamSlots([]);
    } catch (e) {
      console.error(e);
      toast.error(formatAiProviderErrorForUser(e));
    } finally {
      setIsProcessingAdditional(false);
    }
  };

  const extractSummaryFromEvolutions = async () => {
    if (!patientId) {
      toast.error("Selecione um paciente");
      return;
    }
    if (documentType === "RECIBO") {
      toast.error(
        "Recibo não usa resumo clínico das evoluções. Escolha outro tipo ou escreva o texto."
      );
      return;
    }
    if (transcription.trim().length > 0) {
      const ok = window.confirm(
        "Substituir o texto atual pelo resumo extraído das evoluções?"
      );
      if (!ok) return;
    }
    setIsExtractingClinicalSummary(true);
    try {
      const r = await extractClinicalSummaryFromPatientEvolutions({
        patientId,
        documentType,
      });
      if ("error" in r) {
        toast.error(formatAiProviderErrorForUser(r.error));
        return;
      }
      setTranscription(r.body);
      toast.success("Texto preenchido com resumo das evoluções.");
    } catch (e) {
      console.error(e);
      toast.error(formatAiProviderErrorForUser(e));
    } finally {
      setIsExtractingClinicalSummary(false);
    }
  };

  const reviseWithAI = async () => {
    if (!transcription.trim()) {
      toast.error("Escreva ou grave conteúdo antes de revisar");
      return;
    }
    const mergedAudioOrFiles =
      transcription.includes("--- Exames / anexos ---") ||
      transcription.includes("--- Informações adicionais (áudio) ---");
    setIsRevisingWithAI(true);
    try {
      const r = await reviseClinicalDocumentDraft({
        content: transcription,
        documentType,
        patientId: patientId || undefined,
        hasMergedAudioOrFileSections: mergedAudioOrFiles,
      });
      if ("error" in r) {
        toast.error(formatAiProviderErrorForUser(r.error));
        return;
      }
      setTranscription(r.body);
      if (r.usedEvolutionContext) {
        toast.success("Rascunho expandido com base nas evoluções e na ficha do paciente.");
      } else {
        toast.success("Texto revisado");
      }
    } catch (e) {
      console.error(e);
      toast.error(formatAiProviderErrorForUser(e));
    } finally {
      setIsRevisingWithAI(false);
    }
  };

  const handleUploadTemplate = async () => {
    const input = templateFileRef.current;
    const file = input?.files?.[0];
    if (!file) {
      toast.error("Escolha um ficheiro");
      return;
    }
    setTemplateUploading(true);
    try {
      const fd = new FormData();
      fd.append("documentType", documentType);
      if (templateLabel.trim()) fd.append("label", templateLabel.trim());
      fd.append("file", file);
      const res = await uploadUserDocumentTemplate(fd);
      if (!res.success) {
        toast.error(res.error || "Falha no upload");
        return;
      }
      toast.success("Modelo guardado");
      setTemplateLabel("");
      if (input) input.value = "";
      await refreshTemplates();
    } finally {
      setTemplateUploading(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    const res = await deleteUserDocumentTemplate(id);
    if (!res.success) {
      toast.error(res.error || "Erro ao remover");
      return;
    }
    toast.success("Modelo removido");
    await refreshTemplates();
  };

  const handleGenerate = async () => {
    if (!patientId) {
      toast.error("Selecione um paciente");
      return;
    }
    if (transcription.trim().length < 10) {
      toast.error("Descreva o documento (mínimo 10 caracteres)");
      return;
    }
    setGenerating(true);
    try {
      const result = await generateClinicalDocument({
        patientId,
        documentType,
        destinationEmail: destinationEmail.trim(),
        transcription,
        professionalName: professionalData.nome,
        profession: professionalData.profissao,
        councilType: professionalData.conselho,
        councilNumber: professionalData.numeroConselho,
        officeAddress: professionalData.officeAddress,
        phone: professionalData.phone,
        professionalEmail: professionalData.email || undefined,
        logo,
      });
      if (!result.success || !result.pdfBase64) {
        toast.error(formatAiProviderErrorForUser(result.error || "Erro ao gerar"));
        if (result.quotaExceeded) {
          toast.warning("Limite de documentos atingido", {
            description: `Plano Free: até ${FREE_AI_DOCUMENTS_PER_MONTH} documentos por IA por mês (UTC).`,
          });
          setUpgradeLimitKind("documents");
        }
        return;
      }
      const link = document.createElement("a");
      link.href = `data:application/pdf;base64,${result.pdfBase64}`;
      link.download = result.fileName || "documento.pdf";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setDone({
        publicUrl: result.publicUrl || "",
        fileName: result.fileName || "documento.pdf",
        emailSent: !!result.emailSent,
        shareUrl: result.shareUrl,
      });
      toast.success(
        result.emailSent
          ? "Documento gerado, enviado por e-mail e descarregado"
          : "Documento gerado e descarregado"
      );
      const q = await getDocumentGenerationQuota();
      if (q.success && q.usedThisMonth !== undefined) {
        setQuota({
          used: q.usedThisMonth,
          limit: q.limitThisMonth ?? null,
          unlimited: !!q.unlimited,
        });
      }
    } catch (e) {
      console.error(e);
      toast.error(formatAiProviderErrorForUser(e));
    } finally {
      setGenerating(false);
    }
  };

  const resetAnother = () => {
    setDone(null);
    setTranscription("");
    setDestinationEmail("");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="h-10 w-10 animate-spin text-teal-500" />
      </div>
    );
  }

  if (patients.length === 0) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-10 px-4">
        <div className="max-w-lg mx-auto text-center space-y-4">
          <p className="text-slate-600 dark:text-slate-400">
            Cadastre um paciente ao criar uma Nova Evolução; depois poderá gerar documentos aqui.
          </p>
          <Button asChild>
            <Link href="/dashboard/new-evolution">Nova Evolução</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-2 flex items-center gap-2">
          <FileText className="h-8 w-8 text-teal-500" />
          Gerar documento clínico
        </h1>
        <p className="text-slate-600 dark:text-slate-400 mb-6">
          Pedidos de exames, recibos, laudos e outros — com IA, guardados na pasta
          Exames/Documentos do paciente.
        </p>

        {quota && !quota.unlimited && quota.limit != null && (
          <p className="mb-4 text-sm text-green-700 dark:text-green-400">
            Plano FREE: {quota.used}/{quota.limit} documentos por IA este mês (UTC).
          </p>
        )}

        {done ? (
          <Card className="border-teal-500/30 bg-white dark:bg-slate-900">
            <CardHeader>
              <CardTitle>Documento pronto</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {done.emailSent
                  ? "O PDF foi enviado para o e-mail indicado e descarregado neste dispositivo."
                  : "O PDF foi descarregado neste dispositivo. Não foi pedido envio por e-mail ou o servidor de e-mail não está configurado."}
              </p>
              {(done.shareUrl || done.publicUrl) && (
                <Button
                  type="button"
                  className="w-full gap-2 bg-green-600 hover:bg-green-700 text-white"
                  onClick={() =>
                    window.open(
                      `https://wa.me/?text=${encodeURIComponent(
                        formatWhatsAppDocumentShareMessage(
                          done.fileName,
                          done.shareUrl || done.publicUrl
                        )
                      )}`,
                      "_blank"
                    )
                  }
                >
                  <MessageCircle className="h-4 w-4" />
                  Enviar por WhatsApp
                </Button>
              )}
              <Button
                type="button"
                className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                onClick={resetAnother}
              >
                Gerar outro documento
              </Button>
              <Button type="button" className="w-full bg-blue-600 hover:bg-blue-700 text-white" asChild>
                <Link href="/dashboard">Voltar para o dashboard</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-6">
              <CardHeader>
                <CardTitle>Paciente e tipo de documento</CardTitle>
              </CardHeader>
              <CardContent className="grid md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Paciente</Label>
                  <select
                    value={patientId}
                    onChange={(e) => setPatientId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="">Selecione…</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>Tipo de documento</Label>
                  <select
                    value={documentType}
                    onChange={(e) =>
                      setDocumentType(e.target.value as ClinicalDocumentTypeKey)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {CLINICAL_DOCUMENT_TYPE_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {CLINICAL_DOCUMENT_TYPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2 space-y-2">
                  <Label>E-mail de destino (opcional)</Label>
                  <Input
                    type="email"
                    value={destinationEmail}
                    onChange={(e) => setDestinationEmail(e.target.value)}
                    placeholder="Deixe vazio para só descarregar o PDF neste dispositivo"
                    className="bg-white dark:bg-slate-950"
                  />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    O documento será enviado para o endereço de e-mail preenchido.
                  </p>
                </div>
              </CardContent>
            </Card>

            <EvolutionEnrichmentTools
              subtitle="Áudio, arquivos (ex.: captura de pagamento), extrair resumo das evoluções do paciente e revisão com IA — a revisão usa os modelos de referência do tipo de documento selecionado, se existirem."
              isAddingAudio={isAddingAudio}
              startAdditionalRecording={startAdditionalRecording}
              stopAdditionalRecording={stopAdditionalRecording}
              discardAdditionalRecording={discardAdditionalRecording}
              additionalRecordingPaused={additionalRecordingPaused}
              pauseAdditionalRecording={pauseAdditionalRecording}
              resumeAdditionalRecording={resumeAdditionalRecording}
              isProcessingAdditional={isProcessingAdditional}
              isRevisingWithAI={isRevisingWithAI}
              onExtractClinicalSummaryFromEvolutions={() =>
                void extractSummaryFromEvolutions()
              }
              isExtractingClinicalSummary={isExtractingClinicalSummary}
              extractClinicalSummaryDisabled={!patientId || documentType === "RECIBO"}
              additionalExamFiles={documentExamSlots.map((s) => s.file)}
              additionalExamStableKeys={documentExamSlots.map((s) => s.key)}
              additionalExamDisplayNames={documentExamSlots.map(
                (s) => s.displayName
              )}
              attachDisabled={!mergeVisionAllowed}
              attachDisabledHint={
                mergeVisionAllowed
                  ? undefined
                  : "Anexar ficheiros para a IA ler no rascunho requer plano STARTER ou PRO."
              }
              handleAdditionalExamUpload={handleAdditionalExamUpload}
              handleRemoveAdditionalExam={handleRemoveAdditionalExam}
              processAdditionalExams={processAdditionalExams}
              reviseWithAI={reviseWithAI}
              additionalRawTranscription={additionalRawTranscription}
              fileInputResetKey={attachFileInputKey}
              recordingElapsedSeconds={
                isAddingAudio ? additionalRecordingDisplaySec : undefined
              }
              recordingMaxSeconds={
                isAddingAudio ? maxAudioSeconds : undefined
              }
            />

            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-6">
              <CardHeader>
                <CardTitle>Transcrição / texto-base</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  className="min-h-[200px] bg-white dark:bg-slate-950"
                  value={transcription}
                  onChange={(e) => setTranscription(e.target.value)}
                  placeholder="Descreva o conteúdo desejado, dados clínicos relevantes, exames a pedir, etc."
                />
              </CardContent>
            </Card>

            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-6">
              <CardHeader>
                <CardTitle>Modelos de referência (opcional)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Envie PDF ou imagem para a IA imitar estrutura e tom. Identifique o modelo
                  abaixo. Os modelos filtram pelo tipo de documento selecionado acima.
                </p>
                <div className="grid md:grid-cols-2 gap-3">
                  <Input
                    placeholder="Identificação (ex.: modelo da clínica 2025)"
                    value={templateLabel}
                    onChange={(e) => setTemplateLabel(e.target.value)}
                    className="bg-white dark:bg-slate-950"
                  />
                  <Input
                    ref={templateFileRef}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer"
                  />
                </div>
                <Button
                  type="button"
                  onClick={() => void handleUploadTemplate()}
                  disabled={templateUploading}
                  className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {templateUploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Enviar modelo
                </Button>
                {templates.filter((t) => t.documentType === documentType).length >
                  0 && (
                  <ul className="space-y-2 text-sm border-t border-slate-200 dark:border-slate-700 pt-4">
                    {templates
                      .filter((t) => t.documentType === documentType)
                      .map((t) => (
                        <li
                          key={t.id}
                          className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/50 p-2 rounded"
                        >
                          <span className="truncate">
                            {t.label || "Sem rótulo"} ·{" "}
                            {new Date(t.createdAt).toLocaleDateString("pt-BR")}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleDeleteTemplate(t.id)}
                            className="text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </li>
                      ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-6">
              <CardHeader>
                <CardTitle>Dados profissionais</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Nome do profissional</Label>
                    <Input
                      value={professionalData.nome}
                      onChange={(e) =>
                        setProfessionalData({
                          ...professionalData,
                          nome: e.target.value,
                        })
                      }
                      className="bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Profissão</Label>
                    <select
                      value={professionalData.profissao}
                      onChange={(e) => handleProfessionChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="">Selecione…</option>
                      {PROFESSIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Conselho</Label>
                    <Input
                      value={professionalData.conselho}
                      readOnly
                      className="bg-slate-100 dark:bg-slate-800"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Número do conselho</Label>
                    <Input
                      value={professionalData.numeroConselho}
                      onChange={(e) =>
                        setProfessionalData({
                          ...professionalData,
                          numeroConselho: e.target.value,
                        })
                      }
                      placeholder={councilNumberLabel}
                      className="bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Local de atendimento</Label>
                  <Input
                    value={professionalData.officeAddress}
                    onChange={(e) =>
                      setProfessionalData({
                        ...professionalData,
                        officeAddress: e.target.value,
                      })
                    }
                    className="bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Telefone / WhatsApp</Label>
                  <Input
                    value={professionalData.phone}
                    onChange={(e) =>
                      setProfessionalData({
                        ...professionalData,
                        phone: e.target.value,
                      })
                    }
                    className="bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="space-y-2">
                  <Label>E-mail profissional (cabeçalho do PDF)</Label>
                  <Input
                    type="email"
                    value={professionalData.email}
                    onChange={(e) =>
                      setProfessionalData({
                        ...professionalData,
                        email: e.target.value,
                      })
                    }
                    className="bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Logo (opcional)</Label>
                  {logo && (
                    <img
                      src={logo}
                      alt=""
                      className="h-16 w-16 object-contain rounded border mb-2"
                    />
                  )}
                  <Input type="file" accept="image/*" onChange={handleLogoUpload} className="bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer" />
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button
                type="button"
                size="lg"
                disabled={generating}
                onClick={() => void handleGenerate()}
                className="bg-green-600 hover:bg-green-700 gap-2"
              >
                {generating ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    A gerar…
                  </>
                ) : (
                  <>
                    <FileText className="h-5 w-5" />
                    Gerar documento
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </div>

      <PlanLimitUpgradeModal
        open={upgradeLimitKind !== null}
        onClose={() => setUpgradeLimitKind(null)}
        kind={upgradeLimitKind}
        currentPlan={currentPlan}
      />
    </div>
  );
}
