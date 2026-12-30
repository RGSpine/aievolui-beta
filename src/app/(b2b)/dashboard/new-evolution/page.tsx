'use client';

import { useState, useEffect, useRef, useMemo, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { DASHBOARD_HOME_LINK_LABELS } from "@/lib/dashboard-nav-pages";
import { Mic, Square, FileText, Loader2, RefreshCw, Sparkles, X, Wand2, Upload, Lightbulb, Users, LayoutDashboard, CalendarDays, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { generatePDF } from "@/app/actions/generate";
import { getMyProfile } from "@/app/actions/profile";
import { findSimilarPatients, getLastEvolutionCopyDraft, getPatientNewEvolutionPrefill, resumeDeferredEvolutionSessionConsumption, type EvolutionPatientSearchHit, type SimilarPatient } from "@/app/actions/patient";
import { getMyPlanLimits } from "@/app/actions/billing";
import { createPatientPurchase } from "@/app/actions/clinic-finances";
import {
  formatEvolutionFinanceFollowUp,
  formatEvolutionSessionConsumptionMessage,
  type EvolutionSessionConsumptionSummary,
} from "@/lib/finance/evolution-session-consumption";
import { buildFinanceDeepLink } from "@/lib/finance/finance-deep-link";
import { getAppointmentEvolutionBootstrap } from "@/app/actions/appointment";
import type { AppointmentEvolutionBootstrap } from "@/server/services/appointment-evolution-link";
import { AppointmentEvolutionContextBanner } from "@/components/dashboard/AppointmentEvolutionContextBanner";
import { CopyLastEvolutionPanel } from "@/components/dashboard/CopyLastEvolutionPanel";
import {
  buildClinicalContinuationExistingContent,
  ensureEvolutionCopyDraftArtifacts,
  type EvolutionCopyDraft,
} from "@/lib/evolution-copy-draft";
import { EvolveExistingPatientSearch } from "@/components/evolution/EvolveExistingPatientSearch";
import { toast } from "sonner";
import { RecordMicButton } from "@/components/evolution/RecordMicButton";
import { StopRecordingHint } from "@/components/recording/StopRecordingHint";
import { EvolutionStateTransition } from "@/components/evolution/EvolutionStateTransition";
import { motion } from "motion/react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import Link from "next/link";
import Image from "next/image";
import { PlanLimitUpgradeModal } from "@/components/PlanLimitUpgradeModal";
import type { PlanTier } from "@/lib/plan-tier";
import {
  detectPlanLimitKindFromError,
  type PlanLimitKind,
} from "@/lib/plan-limit-upgrade";
import {
  EvolutionArtifactsReviewEditor,
  evolutionArtifactsForPersistence,
} from "@/components/dashboard/EvolutionArtifactsReviewEditor";
import { EvolutionEnrichmentTools } from "@/components/dashboard/EvolutionEnrichmentTools";
import { PatientHistoryImportPanel } from "@/components/dashboard/PatientHistoryImportPanel";
import { RecordingDurationMarker } from "@/components/dashboard/RecordingDurationMarker";
import {
  coerceMedicationsAndSupplementsForReview,
  coercePatientHandoutForReview,
  coerceProfessionalActionsForReview,
  mergeClinicalContinuationArtifacts,
  mergeEvolutionArtifactsPreferringApi,
  type EvolutionArtifactsBundle,
  type MedicationsAndSupplementsStored,
  type PatientHandoutStored,
  type ProfessionalActionsStored,
} from "@/lib/evolution-artifacts";
import { arrayBufferToBase64, downloadPdfFromBase64, isIOSOrSafariPwa } from "@/lib/pdf-client";
import { triggerEvolutionPdfDownload } from "@/lib/evolution-pdf-download";
import {
  fileExtensionForAudioBlob,
  getSupportedRecorderMimeOptions,
} from "@/lib/audio-recording-mime";
import {
  isMediaRecorderPauseSupported,
  startMediaRecorder,
  stopMediaRecorderSafely,
} from "@/lib/media-recorder-safe";
import { cn } from "@/lib/utils";
import {
  resolveEvolutionJobResult,
  isEvolutionPollTimeoutError,
  pollEvolutionJobUntilDone,
} from "@/lib/evolution-async-client";
import {
  dismissEvolutionJobId,
} from "@/lib/evolution-job-dismissed";
import {
  clearPendingEvolutionJob,
  loadPendingEvolutionJob,
  savePendingEvolutionJob,
  type EvolutionPendingJobSource,
} from "@/lib/evolution-pending-job";
import { requestScreenWakeLock, type ScreenWakeLockHandle } from "@/lib/screen-wake-lock";
import { hasUsableEvolutionTranscription } from "@/lib/evolution-long-audio";
import {
  uploadEvolutionAudioBlob,
  describeEvolutionUploadFailure,
  EVOLUTION_PROCESSING_FAILURE_HINT,
} from "@/lib/uploads/direct-upload-client";
import {
  dismissAllEvolutionUploadToasts,
  evolutionUploadToastDismiss,
  evolutionUploadToastProgress,
  evolutionUploadToastStart,
  EVOLUTION_UPLOAD_TOAST_ADDITIONAL,
  EVOLUTION_UPLOAD_TOAST_MAIN,
} from "@/lib/evolution-upload-toast";
import { formatAudioLimitPhraseFromSeconds } from "@/lib/plan-limits";
import { buildRecordingTipSteps, recordingAudioLimitBulletText } from "@/lib/recording-tip-steps";
import type { EvolutionServiceSuggestion } from "@/lib/evolution-service-suggestion";
import type {
  CommercialPaymentMethod,
  EnrichedEvolutionServiceSuggestion,
} from "@/lib/evolution-commercial-plan";
import {
  dismissCommercialPlanReminder,
  saveCommercialPlanReminder,
} from "@/lib/evolution-commercial-plan";
import {
  centsToRawInput,
  METHOD_PT,
  rawMoneyToCents,
} from "@/components/dashboard/finances/finance-format";
import type { FinancialTransactionMethod } from "@prisma/client";
import { ageLabelFromBirthAndAttendance } from "@/lib/patient-age";
import {
  emptyContactsForm,
  mergeFormContactsKeepExisting,
} from "@/lib/patient-optional-contacts";
import { PatientOptionalContactsFields } from "@/components/dashboard/PatientOptionalContactsFields";

type AppState = "initial" | "recording" | "processing" | "review";
type EvolutionApiSuccess = {
  nome?: string;
  idade?: string;
  dataAtendimento?: string;
  queixa?: string;
  diagnostico?: string;
  conduta?: string;
  telefone?: string;
  nomePai?: string;
  nomeMae?: string;
  nomeAcompanhante?: string;
  telefoneAcompanhante?: string;
  technicalTranscription?: string;
  transcricao_corrigida?: string;
  examsAnalysis?: string;
  clinicalMeta?: Record<string, string | undefined>;
  professionalActions?: ProfessionalActionsStored;
  patientHandout?: PatientHandoutStored;
  medicationsAndSupplements?: MedicationsAndSupplementsStored;
  financialServiceSuggestion?: EnrichedEvolutionServiceSuggestion | EvolutionServiceSuggestion | null;
  groundingWarnings?: string[];
  /** Gate do harness: diagnóstico/conduta com termo clínico sem base no relato. */
  requiresClinicalReview?: boolean;
};

/** Pré-carregamento do cronómetro antes de `getMyPlanLimits()` — alinhado ao FREE em `plan-limits`. */
const BASICO_AUDIO_DEFAULT_SECONDS = 120;

function applyEvolutionArtifactsFromApi(
  data: {
    clinicalMeta?: Record<string, string | undefined>;
    professionalActions?: unknown;
    patientHandout?: unknown;
    medicationsAndSupplements?: unknown;
  },
  previous?: Partial<EvolutionArtifactsBundle>,
  continuation = false,
) {
  const fromApi = {
    clinicalMeta: data.clinicalMeta,
    professionalActions: coerceProfessionalActionsForReview(data.professionalActions),
    patientHandout: coercePatientHandoutForReview(data.patientHandout),
    medicationsAndSupplements: coerceMedicationsAndSupplementsForReview(
      data.medicationsAndSupplements,
    ),
  };
  if (continuation) return mergeClinicalContinuationArtifacts(fromApi, previous);
  return mergeEvolutionArtifactsPreferringApi(fromApi, previous);
}

function notifyGroundingWarnings(data: { groundingWarnings?: unknown; requiresClinicalReview?: boolean }) {
  const warnings = Array.isArray(data.groundingWarnings)
    ? data.groundingWarnings.filter((w): w is string => typeof w === "string")
    : [];
  if (warnings.length === 0 && !data.requiresClinicalReview) return;
  toast.warning("A IA citou termos que não estavam no seu relato", {
    id: "clinical-grounding",
    description:
      warnings.slice(0, 3).join(" ") ||
      "Revise diagnóstico e conduta antes de salvar a evolução.",
    duration: 12_000,
  });
}

function evolutionTranscriptionFromApi(data: EvolutionApiSuccess): string {
  return (data.technicalTranscription || data.transcricao_corrigida || "").trim();
}

function requireEvolutionTranscription(data: EvolutionApiSuccess): void {
  if (!hasUsableEvolutionTranscription(data)) {
    throw new Error(
      "A transcrição do áudio não foi gerada. Tente gravar novamente ou divida a consulta em partes menores.",
    );
  }
}

function contactsFromEvolutionApi(
  prev: {
    telefone?: string | null;
    nomePai?: string | null;
    nomeMae?: string | null;
    nomeAcompanhante?: string | null;
    telefoneAcompanhante?: string | null;
  },
  data: EvolutionApiSuccess,
) {
  return mergeFormContactsKeepExisting(
    {
      telefone: prev.telefone ?? undefined,
      nomePai: prev.nomePai ?? undefined,
      nomeMae: prev.nomeMae ?? undefined,
      nomeAcompanhante: prev.nomeAcompanhante ?? undefined,
      telefoneAcompanhante: prev.telefoneAcompanhante ?? undefined,
    },
    {
      telefone: data.telefone,
      nomePai: data.nomePai,
      nomeMae: data.nomeMae,
      nomeAcompanhante: data.nomeAcompanhante,
      telefoneAcompanhante: data.telefoneAcompanhante,
    },
  );
}

function isoToPtBrDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  if (!year || !month || !day) return new Date().toLocaleDateString("pt-BR");
  return `${day.padStart(2, "0")}/${month.padStart(2, "0")}/${year}`;
}

function ptBrToIsoDate(ptBrDate: string): string | null {
  const match = ptBrDate.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const [, day, month, year] = match;
  const d = day!.padStart(2, "0");
  const m = month!.padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function normalizeDateToPtBr(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  const br = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (br) {
    const [, d, m, y] = br;
    return `${d!.padStart(2, "0")}/${m!.padStart(2, "0")}/${y}`;
  }
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) {
    const [, y, m, d] = iso;
    return `${d!.padStart(2, "0")}/${m!.padStart(2, "0")}/${y}`;
  }
  return null;
}

// Tipos para Speech Recognition
interface SpeechRecognitionConstructor {
  new (): SpeechRecognition;
}

declare global {
  interface Window {
    SpeechRecognition: SpeechRecognitionConstructor;
    webkitSpeechRecognition: SpeechRecognitionConstructor;
  }
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: SpeechRecognitionErrorEvent) => void;
  onend: () => void;
}

interface SpeechRecognitionEvent {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionResultList {
  length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionResult {
  length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
  isFinal: boolean;
}

interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionErrorEvent {
  error: string;
  message: string;
}

// Profissão/conselho na Nova Evolução vêm do cadastro (read-only). Cadastro e Meu Perfil mantêm o select editável.

export default function NewEvolutionPageWrapper() {
  return (
    <Suspense fallback={null}>
      <NewEvolutionPage />
    </Suspense>
  );
}

function NewEvolutionPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const [isUploading, setIsUploading] = useState(false);

  const patientIdFromUrl = searchParams.get("patientId");
  const copyLastRequested = searchParams.get("copyLast") === "1";

  const [state, setState] = useState<AppState>("initial");
  /** Com patientId/copyLast: já entra no formulário (evita flash da tela de gravação). */
  const [step, setStep] = useState<'recording' | 'form'>(() =>
    patientIdFromUrl || copyLastRequested ? "form" : "recording",
  );
  const [transcription, setTranscription] = useState("");
  const [examsText, setExamsText] = useState("");
  const [rawTranscription, setRawTranscription] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  /** Enquanto copyLast=1 carrega a base, não mostrar mic/«Nova Evolução» vazia. */
  const [copyLastHydrating, setCopyLastHydrating] = useState(copyLastRequested);
  const [recoverableJobId, setRecoverableJobId] = useState<string | null>(null);
  const [isRecoveringJob, setIsRecoveringJob] = useState(false);
  const [recoverableJobSource, setRecoverableJobSource] =
    useState<EvolutionPendingJobSource>("main");
  const [isExamsOnlyMode, setIsExamsOnlyMode] = useState(false); // Para mensagem de processamento
  const [recognition, setRecognition] = useState<SpeechRecognition | null>(null);
  const finalTranscriptRef = useRef("");
  // Flag para saber se os dados vieram de um paciente existente (protege contra sobrescrita)
  const cameFromPatientPage = useRef(false);
  
  // Detecção de nomes similares (apenas no fluxo de novos pacientes)
  const [similarPatientMatch, setSimilarPatientMatch] = useState<SimilarPatient | null>(null);
  const [showSimilarWarning, setShowSimilarWarning] = useState(false);
  const [linkedToExistingPatient, setLinkedToExistingPatient] = useState(false);
  const linkedPatientIdRef = useRef<string | null>(null);
  /** Nome para o qual o utilizador já respondeu NÃO — evita reabrir no mesmo valor. */
  const dismissedSimilarNomeRef = useRef<string | null>(null);
  /** Query que disparou o aviso atual (nunca o nome do paciente já cadastrado). */
  const similarSearchQueryRef = useRef<string | null>(null);
  const similarCheckSeqRef = useRef(0);
  const [appointmentBootstrap, setAppointmentBootstrap] =
    useState<AppointmentEvolutionBootstrap | null>(null);
  const appointmentBootstrapAttemptedRef = useRef(false);
  const [activePatientId, setActivePatientId] = useState<string | null>(null);
  /** Última evolução usada como base quando o profissional escolhe um paciente já cadastrado. */
  const clinicalContinuationRef = useRef("");
  const continuationDraftRef = useRef<EvolutionCopyDraft | null>(null);
  const [existingPatientChip, setExistingPatientChip] = useState<{
    name: string;
    detail: string;
  } | null>(null);
  const [existingPatientBusy, setExistingPatientBusy] = useState(false);
  const [financialServiceSuggestion, setFinancialServiceSuggestion] =
    useState<EnrichedEvolutionServiceSuggestion | null>(null);
  const [acceptFinancialSuggestion, setAcceptFinancialSuggestion] = useState(false);
  /** Entrada no Consultório Financeiro ao vincular (default: sim — caixa como fonte de verdade). */
  const [registerEvolutionPayment, setRegisterEvolutionPayment] = useState(true);
  const [suggestedPaymentMethod, setSuggestedPaymentMethod] =
    useState<CommercialPaymentMethod>("PIX");
  const [suggestedPurchaseType, setSuggestedPurchaseType] =
    useState<"SINGLE" | "PACKAGE">("SINGLE");
  const [suggestedSessionCount, setSuggestedSessionCount] = useState("10");
  const [suggestedPriceRaw, setSuggestedPriceRaw] = useState("");
  const [lastSessionConsumption, setLastSessionConsumption] =
    useState<EvolutionSessionConsumptionSummary | null>(null);
  const [savedPatientIdForNav, setSavedPatientIdForNav] = useState<string | null>(null);
  /** Plano ativo (sessões PENDING) do paciente vinculado — baixa automática na data da evolução. */
  const [pendingPlanSessionCount, setPendingPlanSessionCount] = useState(0);
  const [activePlanServiceName, setActivePlanServiceName] = useState<string | null>(null);
  const pendingPlanSessionCountRef = useRef(0);
  pendingPlanSessionCountRef.current = pendingPlanSessionCount;
  const copyLastFromUrlRef = useRef(copyLastRequested);
  copyLastFromUrlRef.current = copyLastRequested;

  /** Extras da IA (clinicalMeta, artefactos) — repassados ao salvar evolução com o PDF. */
  const evolutionExtrasRef = useRef<{
    clinicalMeta?: Record<string, string | undefined>;
    professionalActions?: ProfessionalActionsStored;
    patientHandout?: PatientHandoutStored;
    medicationsAndSupplements?: MedicationsAndSupplementsStored;
    requiresClinicalReview?: boolean;
  }>({});

  /** Termos sem base no relato → exige revisão explícita antes de salvar. */
  const [requiresClinicalReview, setRequiresClinicalReview] = useState(false);
  const [clinicalReviewAcknowledged, setClinicalReviewAcknowledged] = useState(false);

  /** Rascunho editável na tela de revisão — persiste só em JSON (artefactos), não na transcrição. */
  const [reviewProfessionalActions, setReviewProfessionalActions] =
    useState<ProfessionalActionsStored>(() =>
      coerceProfessionalActionsForReview(undefined),
    );
  const [reviewPatientHandout, setReviewPatientHandout] = useState<PatientHandoutStored>(() =>
    coercePatientHandoutForReview(undefined),
  );
  const [reviewMedicationsAndSupplements, setReviewMedicationsAndSupplements] =
    useState<MedicationsAndSupplementsStored>(() =>
      coerceMedicationsAndSupplementsForReview(undefined),
    );

  const syncReviewArtifactsFromExtras = useCallback(() => {
    const extras = evolutionExtrasRef.current;
    // Sempre via coerce*: mesmo shape que o estado inicial (summary opcional omitido).
    setReviewProfessionalActions(
      coerceProfessionalActionsForReview(extras.professionalActions),
    );
    setReviewPatientHandout(coercePatientHandoutForReview(extras.patientHandout));
    setReviewMedicationsAndSupplements(
      coerceMedicationsAndSupplementsForReview(extras.medicationsAndSupplements),
    );
    setRequiresClinicalReview(Boolean(extras.requiresClinicalReview));
    if (!extras.requiresClinicalReview) setClinicalReviewAcknowledged(false);
  }, []);

  const syncFinancialSuggestionFromApi = useCallback((data: EvolutionApiSuccess) => {
    const suggestion = data.financialServiceSuggestion;
    if (!suggestion) return;
    const enriched = suggestion as EnrichedEvolutionServiceSuggestion;
    setFinancialServiceSuggestion({
      ...suggestion,
      purchaseType: enriched.purchaseType ?? "SINGLE",
      sessionCount: enriched.sessionCount ?? 10,
      thisVisitIsPlanSession: Boolean(enriched.thisVisitIsPlanSession),
      autoAcceptRecommended: Boolean(enriched.autoAcceptRecommended),
      catalogMissing: Boolean(enriched.catalogMissing),
      commercialEvidence: enriched.commercialEvidence,
      commercialCarePlan: enriched.commercialCarePlan,
      paymentReceived: enriched.paymentReceived,
      paymentMethod: enriched.paymentMethod,
      amountCents: enriched.amountCents,
      sessionsAlreadyDone: enriched.sessionsAlreadyDone,
    });
    const purchaseType = enriched.purchaseType ?? "SINGLE";
    const sessionCount = String(enriched.sessionCount ?? (purchaseType === "PACKAGE" ? 8 : 1));
    setSuggestedPurchaseType(purchaseType);
    setSuggestedSessionCount(sessionCount);
    const priceCents =
      enriched.amountCents && enriched.amountCents > 0
        ? enriched.amountCents
        : suggestion.defaultPriceCents > 0
          ? suggestion.defaultPriceCents
          : 0;
    setSuggestedPriceRaw(priceCents > 0 ? centsToRawInput(priceCents) : "");
    // Pagamento: se o áudio afirma pago → marcar; se afirma não pago → desmarcar; senão default sim.
    if (enriched.paymentReceived === false) {
      setRegisterEvolutionPayment(false);
    } else if (enriched.paymentReceived === true) {
      setRegisterEvolutionPayment(true);
    } else {
      setRegisterEvolutionPayment(true);
    }
    setSuggestedPaymentMethod(enriched.paymentMethod ?? "PIX");
    // Plano afirmado no áudio + catálogo ok → já marca vincular (user pode desmarcar).
    // Com plano já ativo (PENDING), não auto-marca — a evolução baixa a sessão existente.
    setAcceptFinancialSuggestion(
      Boolean(
        enriched.autoAcceptRecommended &&
          !enriched.catalogMissing &&
          !appointmentBootstrap &&
          pendingPlanSessionCountRef.current <= 0,
      ),
    );

    const pid = linkedPatientIdRef.current ?? activePatientId;
    if (enriched.catalogMissing && pid) {
      saveCommercialPlanReminder(pid, {
        sessionCount: enriched.sessionCount,
        purchaseType: enriched.purchaseType,
        serviceNameHint:
          enriched.commercialCarePlan?.serviceNameHint || suggestion.serviceName,
        evidence: enriched.commercialEvidence,
      });
    } else if (pid && !enriched.catalogMissing) {
      dismissCommercialPlanReminder(pid);
    }
  }, [activePatientId, appointmentBootstrap]);

  // Modal de sucesso após gerar evolução ("Evolução feita! Agora você deseja:")
  const [showEvolutionSuccessModal, setShowEvolutionSuccessModal] = useState(false);
  const [upgradeLimitKind, setUpgradeLimitKind] = useState<PlanLimitKind | null>(null);
  const [upgradeLimitPdfGenerated, setUpgradeLimitPdfGenerated] = useState(false);
  const [currentPlan, setCurrentPlan] = useState<PlanTier>("BASICO");
  const attendanceDateInputRef = useRef<HTMLInputElement | null>(null);
  const todayIso = new Date().toISOString().split("T")[0]!;

  const [patientData, setPatientData] = useState({
    nome: "",
    idade: "",
    dataNascimento: "",
    ...emptyContactsForm(),
    queixa: "",
    diagnostico: "",
    conduta: "",
    dataAtendimento: isoToPtBrDate(todayIso),
  });

  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const lastMainRecordingDurationSecRef = useRef(0);
  const lastAdditionalRecordingDurationSecRef = useRef(0);

  useEffect(() => {
    const derived = ageLabelFromBirthAndAttendance(
      patientData.dataNascimento,
      patientData.dataAtendimento,
    );
    if (derived && derived !== patientData.idade) {
      setPatientData((prev) => ({ ...prev, idade: derived }));
    }
  }, [patientData.dataNascimento, patientData.dataAtendimento, patientData.idade]);

  // Pré-preencher por patientId (ficha do paciente — preferível ao ?patient=nome)
  useEffect(() => {
    let patientId = searchParams.get("patientId");
    if (!patientId && typeof window !== "undefined") {
      patientId = new URLSearchParams(window.location.search).get("patientId");
    }
    const copyLast = searchParams.get("copyLast") === "1";
    if (typeof window !== "undefined" && !copyLast) {
      copyLastFromUrlRef.current =
        new URLSearchParams(window.location.search).get("copyLast") === "1";
    } else {
      copyLastFromUrlRef.current = copyLast;
    }
    if (copyLastFromUrlRef.current) {
      setCopyLastHydrating(true);
      setStep("form");
    }

    if (!patientId) return;

    void getPatientNewEvolutionPrefill(patientId).then((res) => {
      if (!res.success) {
        toast.error(res.error ?? "Paciente inválido.");
        if (copyLastFromUrlRef.current) setCopyLastHydrating(false);
        return;
      }
      if (!res.data) {
        toast.error("Paciente inválido.");
        if (copyLastFromUrlRef.current) setCopyLastHydrating(false);
        return;
      }
      const data = res.data;
      cameFromPatientPage.current = true;
      setLinkedToExistingPatient(true);
      linkedPatientIdRef.current = data.patientId;
      setActivePatientId(data.patientId);
      setPendingPlanSessionCount(data.pendingPlanSessionCount ?? 0);
      setActivePlanServiceName(data.activePlanServiceName ?? null);
      setStep("form");
      setPatientData((prev) => ({
        ...prev,
        nome: data.name,
        dataNascimento: data.dateOfBirth || prev.dataNascimento,
        idade:
          ageLabelFromBirthAndAttendance(
            data.dateOfBirth || prev.dataNascimento,
            prev.dataAtendimento,
          ) ||
          data.age ||
          prev.idade,
        diagnostico: data.diagnosis || prev.diagnostico,
        telefone: data.phone || prev.telefone,
        nomePai: data.fatherName || prev.nomePai,
        nomeMae: data.motherName || prev.nomeMae,
        nomeAcompanhante: data.companionName || prev.nomeAcompanhante,
        telefoneAcompanhante: data.companionPhone || prev.telefoneAcompanhante,
      }));
    });
  }, [searchParams]);

  // Pré-preencher dados do paciente se vindo da página de um paciente (legado ?patient=nome)
  // Usa tanto searchParams (React) quanto window.location.search (fallback) para máxima robustez
  useEffect(() => {
    let patientName = searchParams.get("patient");
    let patientAge = searchParams.get("age");
    let patientDiagnosis = searchParams.get("diagnosis");

    // Fallback: ler diretamente da URL caso searchParams não tenha os valores
    if (!patientName && typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      patientName = urlParams.get("patient");
      patientAge = urlParams.get("age");
      patientDiagnosis = urlParams.get("diagnosis");
    }

    if (patientName) {
      cameFromPatientPage.current = true;
      setStep('form'); // Ir direto para o formulário
      setPatientData(prev => ({
        ...prev,
        nome: patientName || prev.nome,
        idade: patientAge || prev.idade,
        diagnostico: patientDiagnosis || prev.diagnostico,
      }));
    }
  }, [searchParams]);

  // Pré-preencher a partir de marcação na agenda (?appointmentId=)
  useEffect(() => {
    let appointmentId = searchParams.get("appointmentId");
    if (!appointmentId && typeof window !== "undefined") {
      appointmentId = new URLSearchParams(window.location.search).get("appointmentId");
    }
    if (!appointmentId || appointmentBootstrapAttemptedRef.current) return;
    appointmentBootstrapAttemptedRef.current = true;

    void getAppointmentEvolutionBootstrap(appointmentId).then((res) => {
      if (!res.success) {
        toast.error(res.error ?? "Marcação inválida.");
        router.replace("/dashboard/agenda");
        return;
      }
      if (!res.data) {
        toast.error("Marcação inválida.");
        router.replace("/dashboard/agenda");
        return;
      }
      const data = res.data;
      if (!data.canStartEvolution) {
        toast.error(data.blockReason ?? "Marcação indisponível.");
        if (data.existingEvolutionId) {
          router.replace(`/dashboard/patients/${data.patientId}`);
        } else {
          router.replace("/dashboard/agenda");
        }
        return;
      }

      setAppointmentBootstrap(data);
      setPatientData((prev) => ({
        ...prev,
        nome: data.patientName,
        dataNascimento: data.patientDateOfBirth || prev.dataNascimento,
        idade:
          ageLabelFromBirthAndAttendance(
            data.patientDateOfBirth || prev.dataNascimento,
            data.attendanceDatePtBr,
          ) ||
          data.patientAge ||
          prev.idade,
        diagnostico: data.patientDiagnosis || prev.diagnostico,
        dataAtendimento: data.attendanceDatePtBr,
        telefone: data.patientPhone || prev.telefone,
        nomePai: data.patientFatherName || prev.nomePai,
        nomeMae: data.patientMotherName || prev.nomeMae,
        nomeAcompanhante: data.patientCompanionName || prev.nomeAcompanhante,
        telefoneAcompanhante: data.patientCompanionPhone || prev.telefoneAcompanhante,
      }));

      if (data.requiresPatientLinkChoice) {
        cameFromPatientPage.current = false;
        setLinkedToExistingPatient(false);
        linkedPatientIdRef.current = null;
        setPendingPlanSessionCount(0);
        setActivePlanServiceName(null);
        void findSimilarPatients(data.similarSearchName).then((result) => {
          if (result.success && result.similarPatients && result.similarPatients.length > 0) {
            similarSearchQueryRef.current = data.similarSearchName.trim();
            setSimilarPatientMatch(result.similarPatients[0]);
            setShowSimilarWarning(true);
          }
        });
      } else {
        cameFromPatientPage.current = true;
        linkedPatientIdRef.current = data.patientId;
        setLinkedToExistingPatient(true);
        setActivePatientId(data.patientId);
        void getPatientNewEvolutionPrefill(data.patientId).then((prefill) => {
          if (prefill.success && prefill.data) {
            setPendingPlanSessionCount(prefill.data.pendingPlanSessionCount ?? 0);
            setActivePlanServiceName(prefill.data.activePlanServiceName ?? null);
          }
        });
      }
    });
  }, [searchParams, router]);

  // Dados profissionais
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
  const [examFiles, setExamFiles] = useState<File[]>([]);
  /** Modo importar paciente de outra plataforma (abaixo dos anexos da evolução do dia). */
  const [historyImportMode, setHistoryImportMode] = useState(false);

  // Limites de áudio do plano
  const [maxAudioSeconds, setMaxAudioSeconds] = useState<number>(BASICO_AUDIO_DEFAULT_SECONDS);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  /** Mantém o valor exibido no cronómetro ao pausar/retomar (o interval não depende só do closure). */
  const recordingSecondsRef = useRef(0);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [mainRecordingPaused, setMainRecordingPaused] = useState(false);
  const [additionalRecordingPaused, setAdditionalRecordingPaused] = useState(false);
  const maxAudioSecondsRef = useRef(BASICO_AUDIO_DEFAULT_SECONDS);
  /** Quando true, o próximo `onstop` do MediaRecorder principal só limpa o stream e volta à tela inicial — sem `processAudio`. */
  const discardMainRecordingRef = useRef(false);
  const processAbortRef = useRef<AbortController | null>(null);
  const recoveryAbortRef = useRef<AbortController | null>(null);
  const userCancelledProcessingRef = useRef(false);
  const wakeLockRef = useRef<ScreenWakeLockHandle | null>(null);
  /** Idem para o gravador de áudio adicional no formulário (merge). */
  const discardAdditionalRecordingRef = useRef(false);
  /** Permite retentativas da Web Speech só enquanto a gravação principal está ativa. */
  const allowMainLiveSpeechRef = useRef(false);
  const mainLiveSpeechNetworkRetriesRef = useRef(0);
  const allowAdditionalLiveSpeechRef = useRef(false);
  const additionalLiveSpeechNetworkRetriesRef = useRef(0);

  useEffect(() => {
    getMyPlanLimits().then((res) => {
      if (res.success && res.limits) {
        const secs = res.limits.maxAudioMinutes * 60;
        setMaxAudioSeconds(secs);
        maxAudioSecondsRef.current = secs;
        if (res.plan) {
          setCurrentPlan(res.plan);
        }
      }
    });
  }, []);

  const releaseScreenWakeLock = useCallback(async () => {
    const handle = wakeLockRef.current;
    wakeLockRef.current = null;
    if (handle) {
      await handle.release();
    }
  }, []);

  const acquireScreenWakeLock = useCallback(async () => {
    await releaseScreenWakeLock();
    wakeLockRef.current = await requestScreenWakeLock();
  }, [releaseScreenWakeLock]);

  useEffect(() => {
    return () => {
      userCancelledProcessingRef.current = false;
      processAbortRef.current?.abort();
      recoveryAbortRef.current?.abort();
      dismissAllEvolutionUploadToasts();
      void releaseScreenWakeLock();
    };
  }, [releaseScreenWakeLock]);

  const maxAudioMinutesForTips = useMemo(() => {
    if (!Number.isFinite(maxAudioSeconds)) return Number.POSITIVE_INFINITY;
    return maxAudioSeconds / 60;
  }, [maxAudioSeconds]);

  const mobileRecordingTipSteps = useMemo(
    () => buildRecordingTipSteps(maxAudioMinutesForTips),
    [maxAudioMinutesForTips],
  );

  // Estados para o fluxo inverso (página de edição)
  const [isAddingAudio, setIsAddingAudio] = useState(false);
  const [additionalAudioRecorder, setAdditionalAudioRecorder] = useState<MediaRecorder | null>(null);
  const [additionalRecognition, setAdditionalRecognition] = useState<SpeechRecognition | null>(null);
  const [additionalRawTranscription, setAdditionalRawTranscription] = useState("");
  const additionalFinalTranscriptRef = useRef("");
  const [isProcessingAdditional, setIsProcessingAdditional] = useState(false);
  const [isRevisingWithAI, setIsRevisingWithAI] = useState(false);

  useEffect(() => {
    if (!isProcessing && !isProcessingAdditional) {
      void releaseScreenWakeLock();
      return;
    }
    void acquireScreenWakeLock();
  }, [isProcessing, isProcessingAdditional, acquireScreenWakeLock, releaseScreenWakeLock]);
  const [additionalExamFiles, setAdditionalExamFiles] = useState<File[]>([]);
  const [attachFileInputKey, setAttachFileInputKey] = useState(0);

  // Verificar pacientes com nomes similares (fluxo de novos pacientes).
  // NÃO filtrar por currentPlan no cliente: o default é BASICO e o plano chega async —
  // isso silenciava o aviso após áudio (closure stale). O server action já aplica o gate.
  const checkSimilarPatients = useCallback(async (nome: string) => {
    if (cameFromPatientPage.current || linkedPatientIdRef.current) {
      return;
    }
    const trimmed = nome.trim();
    if (trimmed.length < 2) {
      return;
    }
    const dismissed = dismissedSimilarNomeRef.current;
    if (dismissed && dismissed.toLowerCase() === trimmed.toLowerCase()) {
      return;
    }

    const seq = ++similarCheckSeqRef.current;
    try {
      const result = await findSimilarPatients(trimmed);
      if (seq !== similarCheckSeqRef.current) return;
      if (result.success && result.similarPatients && result.similarPatients.length > 0) {
        similarSearchQueryRef.current = trimmed;
        setSimilarPatientMatch(result.similarPatients[0]!);
        setShowSimilarWarning(true);
      } else {
        similarSearchQueryRef.current = null;
        setSimilarPatientMatch(null);
        setShowSimilarWarning(false);
      }
    } catch (error) {
      console.error("Erro ao verificar nomes similares:", error);
    }
  }, []);

  // Função para fazer upload da logo
  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        setLogo(result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Função para fazer upload de múltiplos exames
  const handleExamUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const currentCount = examFiles.length;
    const newFilesCount = files.length;
    const totalCount = currentCount + newFilesCount;

    // Verificar limite de 3 arquivos
    if (totalCount > 3) {
      toast.error("Limite de 3 arquivos excedido", {
        description: `Você já tem ${currentCount} arquivo(s). Pode adicionar no máximo ${3 - currentCount} arquivo(s) mais.`,
      });
      // Limpar o input
      event.target.value = '';
      return;
    }

    // Armazenar arquivos File diretamente (sem conversão para base64 no frontend)
    const filesArray = Array.from(files);
    setExamFiles(prev => [...prev, ...filesArray]);

    // Limpar o input para permitir reupload do mesmo arquivo
    event.target.value = '';
  };

  // Função para remover um arquivo de exame específico
  const handleRemoveExam = (index: number) => {
    setExamFiles(prev => prev.filter((_, i) => i !== index));
  };

  // Atualizar label do número do conselho baseado na profissão (fixa do cadastro)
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

  // Carregar dados do perfil do usuário automaticamente ao montar
  useEffect(() => {
    const loadUserProfile = async () => {
      try {
        const result = await getMyProfile();
        
        if (result.success && result.profile) {
          const profile = result.profile;
          setProfessionalData({
            nome: profile.name || "",
            profissao: profile.profession || "",
            conselho: profile.councilType || "",
            numeroConselho: profile.councilNumber || "",
            officeAddress: profile.officeAddress || "",
            phone: profile.phone || "",
            email: profile.email || "",
          });
          
          // Carregar logo se existir (converter URL para base64)
          if (profile.clinicLogoUrl) {
            try {
              const response = await fetch(profile.clinicLogoUrl);
              if (response.ok) {
                const blob = await response.blob();
                const reader = new FileReader();
                reader.onloadend = () => {
                  setLogo(reader.result as string);
                };
                reader.readAsDataURL(blob);
              } else {
                console.warn("Não foi possível carregar a logo do perfil");
              }
            } catch (error) {
              console.error("Erro ao carregar logo:", error);
            }
          }
        }
      } catch (error) {
        console.error("Erro ao carregar perfil:", error);
      }
    };
    
    loadUserProfile();
  }, []);

  // Inicializar Speech Recognition para transcrição em tempo real
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;

      if (SpeechRecognition) {
        const recognitionInstance = new SpeechRecognition() as SpeechRecognition;
        recognitionInstance.continuous = true;
        recognitionInstance.interimResults = true;
        recognitionInstance.lang = "pt-BR";

        recognitionInstance.onresult = (event: SpeechRecognitionEvent) => {
          let interimTranscript = "";
          let finalTranscript = finalTranscriptRef.current;

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalTranscript += transcript + " ";
            } else {
              interimTranscript += transcript;
            }
          }

          finalTranscriptRef.current = finalTranscript;
          setRawTranscription(finalTranscript + interimTranscript);
        };

        recognitionInstance.onerror = (event: SpeechRecognitionErrorEvent) => {
          console.error("Erro no reconhecimento de voz:", event.error);
          if (!allowMainLiveSpeechRef.current) return;
          const code = event.error;
          if (code !== "network" && code !== "aborted") return;
          if (mainLiveSpeechNetworkRetriesRef.current >= 5) {
            toast.warning("Transcrição ao vivo: serviço temporariamente indisponível.", {
              description:
                "A gravação do microfone continua; só o texto em tempo real pode falhar. O áudio enviado à IA não depende disto.",
              duration: 8000,
            });
            return;
          }
          mainLiveSpeechNetworkRetriesRef.current += 1;
          window.setTimeout(() => {
            if (!allowMainLiveSpeechRef.current) return;
            try {
              recognitionInstance.start();
            } catch {
              /* já ativo */
            }
            toast.info("A retomar transcrição ao vivo…", { duration: 2500 });
          }, 1200);
        };

        recognitionInstance.onend = () => {
          // Não reiniciar automaticamente (exceto retentativas em onerror)
        };

        setRecognition(recognitionInstance);
      }
    }
  }, []);

  useEffect(() => {
    if (state !== "recording") {
      setMainRecordingPaused(false);
    }
  }, [state]);

  useEffect(() => {
    if (!isAddingAudio) {
      setAdditionalRecordingPaused(false);
    }
  }, [isAddingAudio]);

  const stopRecordingTimerOnly = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  };

  const clearRecordingTimer = () => {
    stopRecordingTimerOnly();
    recordingSecondsRef.current = 0;
    setRecordingSeconds(0);
  };

  const startRecording = async () => {
    try {
      discardMainRecordingRef.current = false;
      setMainRecordingPaused(false);
      setRawTranscription("");
      finalTranscriptRef.current = "";
      lastMainRecordingDurationSecRef.current = 0;
      
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorderOpts = getSupportedRecorderMimeOptions();
      const recorder = recorderOpts
        ? new MediaRecorder(stream, recorderOpts)
        : new MediaRecorder(stream);
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((track) => track.stop());
        if (discardMainRecordingRef.current) {
          discardMainRecordingRef.current = false;
          setMediaRecorder(null);
          setRawTranscription("");
          finalTranscriptRef.current = "";
          setMainRecordingPaused(false);
          setState("initial");
          setIsProcessing(false);
          return;
        }
        const baseMime =
          (recorder.mimeType && recorder.mimeType.split(";")[0]?.trim()) ||
          (recorderOpts?.mimeType && recorderOpts.mimeType.split(";")[0]?.trim()) ||
          "audio/webm";
        const audioBlob = new Blob(chunks, { type: baseMime || "audio/webm" });
        if (audioBlob.size === 0) {
          toast.error("Nenhum áudio captado. Tente gravar de novo.");
          setIsProcessing(false);
          setState("initial");
          return;
        }
        void processAudio(audioBlob, lastMainRecordingDurationSecRef.current || undefined);
      };

      startMediaRecorder(recorder);
      setMediaRecorder(recorder);

      // Timer de gravação com auto-stop no limite do plano
      recordingSecondsRef.current = 0;
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        recordingSecondsRef.current += 1;
        const elapsed = recordingSecondsRef.current;
        setRecordingSeconds(elapsed);
        if (elapsed >= maxAudioSecondsRef.current) {
          lastMainRecordingDurationSecRef.current = elapsed;
          allowMainLiveSpeechRef.current = false;
          recorder.stop();
          if (recognition) recognition.stop();
          clearRecordingTimer();
          setMainRecordingPaused(false);
          setIsProcessing(true);
          setState("processing");
          toast.warning("Limite de gravação atingido", {
            description: `Seu plano permite até ${formatAudioLimitPhraseFromSeconds(maxAudioSecondsRef.current)} de áudio.`,
          });
          setUpgradeLimitPdfGenerated(false);
          setUpgradeLimitKind("audio");
        }
      }, 1000);
      
      allowMainLiveSpeechRef.current = true;
      mainLiveSpeechNetworkRetriesRef.current = 0;
      if (recognition) {
        try {
          recognition.start();
        } catch (e) {
          console.log("Speech Recognition já estava ativo");
        }
      }
      
      setState("recording");
    } catch (err) {
      alert("Erro ao acessar microfone. Verifique as permissões.");
    }
  };

  const stopRecording = async () => {
    allowMainLiveSpeechRef.current = false;
    lastMainRecordingDurationSecRef.current = recordingSecondsRef.current;
    setMainRecordingPaused(false);
    clearRecordingTimer();
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        /* já parado */
      }
    }
    const rec = mediaRecorder;
    if (!rec) return;
    setIsProcessing(true);
    setState("processing");
    const stopped = await stopMediaRecorderSafely(rec);
    if (!stopped) {
      setMediaRecorder(null);
      setIsProcessing(false);
      setState("initial");
      toast.error("Não foi possível finalizar a gravação.", {
        description: "Tente gravar de novo.",
      });
    }
  };

  const pauseMainRecording = () => {
    const rec = mediaRecorder;
    if (!rec || rec.state !== "recording") return;
    if (!isMediaRecorderPauseSupported(rec)) {
      toast.error("Pausa não é suportada neste dispositivo.", {
        description: "Use o botão vermelho para finalizar ou descarte a gravação.",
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
    allowMainLiveSpeechRef.current = false;
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        /* */
      }
    }
    setMainRecordingPaused(true);
  };

  const resumeMainRecording = () => {
    const rec = mediaRecorder;
    if (!rec || rec.state !== "paused") {
      setMainRecordingPaused(false);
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
      setRecordingSeconds(elapsed);
      if (elapsed >= maxAudioSecondsRef.current) {
        lastMainRecordingDurationSecRef.current = elapsed;
        allowMainLiveSpeechRef.current = false;
        rec.stop();
        if (recognition) {
          try {
            recognition.stop();
          } catch {
            /* */
          }
        }
        clearRecordingTimer();
        setMainRecordingPaused(false);
        setIsProcessing(true);
        setState("processing");
        toast.warning("Limite de gravação atingido", {
          description: `Seu plano permite até ${formatAudioLimitPhraseFromSeconds(maxAudioSecondsRef.current)} de áudio.`,
        });
        setUpgradeLimitPdfGenerated(false);
        setUpgradeLimitKind("audio");
      }
    }, 1000);
    allowMainLiveSpeechRef.current = true;
    mainLiveSpeechNetworkRetriesRef.current = 0;
    if (recognition) {
      try {
        recognition.start();
      } catch {
        console.log("Speech Recognition já estava ativo");
      }
    }
    setMainRecordingPaused(false);
  };

  /** Para e descarta o áudio em andamento; volta à tela inicial de gravação (sem enviar à API). */
  const discardMainRecording = async () => {
    allowMainLiveSpeechRef.current = false;
    clearRecordingTimer();
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        /* já parado */
      }
    }
    const rec = mediaRecorder;
    if (!rec) {
      setMainRecordingPaused(false);
      setRawTranscription("");
      finalTranscriptRef.current = "";
      setState("initial");
      setIsProcessing(false);
      return;
    }
    if (rec.state === "inactive") {
      setMainRecordingPaused(false);
      setMediaRecorder(null);
      setRawTranscription("");
      finalTranscriptRef.current = "";
      setState("initial");
      setIsProcessing(false);
      return;
    }
    discardMainRecordingRef.current = true;
    const stopped = await stopMediaRecorderSafely(rec);
    if (!stopped) {
      discardMainRecordingRef.current = false;
      setMediaRecorder(null);
      setMainRecordingPaused(false);
      setRawTranscription("");
      finalTranscriptRef.current = "";
      setState("initial");
      setIsProcessing(false);
    }
    toast.info("Gravação interrompida", {
      description: "O áudio foi descartado. Você pode gravar de novo quando quiser.",
    });
  };

  const applyMainEvolutionFromApi = useCallback((data: EvolutionApiSuccess) => {
    requireEvolutionTranscription(data);
    setPatientData((prev) => ({
      ...prev,
      nome: cameFromPatientPage.current && prev.nome ? prev.nome : data.nome || prev.nome,
      idade: cameFromPatientPage.current && prev.idade ? prev.idade : data.idade || prev.idade,
      dataAtendimento: normalizeDateToPtBr(data.dataAtendimento) || prev.dataAtendimento,
      queixa: data.queixa || prev.queixa,
      diagnostico:
        cameFromPatientPage.current && prev.diagnostico
          ? prev.diagnostico
          : data.diagnostico || prev.diagnostico,
      conduta: data.conduta || prev.conduta,
      ...contactsFromEvolutionApi(prev, data),
    }));
    setTranscription(evolutionTranscriptionFromApi(data));
    setExamsText(data.examsAnalysis || "");
    evolutionExtrasRef.current = applyEvolutionArtifactsFromApi(
      data,
      evolutionExtrasRef.current,
      Boolean(clinicalContinuationRef.current.trim() || continuationDraftRef.current),
    );
    if (data.requiresClinicalReview) {
      evolutionExtrasRef.current.requiresClinicalReview = true;
    }
    syncReviewArtifactsFromExtras();
    syncFinancialSuggestionFromApi(data);
    notifyGroundingWarnings(data);
    setIsProcessing(false);
    setState("review");
    setStep("form");
    const nomeFinal =
      cameFromPatientPage.current && patientData.nome ? patientData.nome : data.nome || patientData.nome;
    void checkSimilarPatients(nomeFinal);
  }, [patientData.nome, checkSimilarPatients, syncFinancialSuggestionFromApi, syncReviewArtifactsFromExtras]);

  const applyAdditionalEvolutionFromApi = useCallback((data: EvolutionApiSuccess) => {
    requireEvolutionTranscription(data);
    setPatientData((prev) => ({
      ...prev,
      nome: prev.nome || data.nome || "",
      idade: prev.idade || data.idade || "",
      dataAtendimento: normalizeDateToPtBr(data.dataAtendimento) || prev.dataAtendimento,
      queixa: prev.queixa || data.queixa || "",
      diagnostico: prev.diagnostico || data.diagnostico || "",
      conduta: prev.conduta || data.conduta || "",
      ...contactsFromEvolutionApi(prev, data),
    }));
    const newTranscription = evolutionTranscriptionFromApi(data);
    if (newTranscription) {
      setTranscription((prev) => {
        if (!prev?.trim()) return newTranscription;
        const prevHead = prev.trim().slice(0, 180);
        if (prevHead && newTranscription.includes(prevHead)) {
          return newTranscription;
        }
        return `${prev}\n\n--- Informações adicionais (áudio) ---\n\n${newTranscription}`;
      });
    }
    evolutionExtrasRef.current = applyEvolutionArtifactsFromApi(
      data,
      evolutionExtrasRef.current,
      Boolean(clinicalContinuationRef.current.trim() || continuationDraftRef.current),
    );
    if (data.requiresClinicalReview) {
      evolutionExtrasRef.current.requiresClinicalReview = true;
    }
    syncReviewArtifactsFromExtras();
    syncFinancialSuggestionFromApi(data);
    notifyGroundingWarnings(data);
    setAdditionalRawTranscription("");
  }, [syncFinancialSuggestionFromApi, syncReviewArtifactsFromExtras]);

  const resumeEvolutionJob = useCallback(
    async (
      jobId: string,
      source: EvolutionPendingJobSource,
      externalSignal?: AbortSignal,
    ) => {
      setRecoverableJobId(null);
      setIsRecoveringJob(true);
      recoveryAbortRef.current?.abort();
      const ownedController = externalSignal ? null : new AbortController();
      if (ownedController) {
        recoveryAbortRef.current = ownedController;
      }
      const signal = externalSignal ?? ownedController!.signal;

      if (source === "main") {
        setIsExamsOnlyMode(false);
        setIsProcessing(true);
        setState("processing");
      } else {
        setIsProcessingAdditional(true);
      }

      try {
        const polled = await resolveEvolutionJobResult(jobId, signal);
        if (signal.aborted) return;
        clearPendingEvolutionJob();
        dismissEvolutionJobId(jobId);
        const data = polled as EvolutionApiSuccess;
        if (source === "main") {
          applyMainEvolutionFromApi(data);
          toast.success("Evolução recuperada com sucesso!");
        } else {
          applyAdditionalEvolutionFromApi(data);
          setIsProcessingAdditional(false);
          toast.success("Áudio adicional recuperado!");
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          if (!userCancelledProcessingRef.current) {
            if (source === "main") {
              setIsProcessing(false);
              setState("initial");
            } else {
              setIsProcessingAdditional(false);
            }
            setRecoverableJobId(jobId);
            setRecoverableJobSource(source);
          }
          return;
        }
        if (isEvolutionPollTimeoutError(error)) {
          setRecoverableJobId(error.jobId);
          setRecoverableJobSource(source);
          if (source === "main") {
            setIsProcessing(false);
            setState("initial");
          } else {
            setIsProcessingAdditional(false);
          }
          toast.warning("Ainda processando no servidor", {
            description:
              "O áudio continua na fila. Toque em «Recuperar evolução» ou volte a esta página em alguns minutos.",
            duration: 14_000,
          });
          return;
        }
        clearPendingEvolutionJob();
        const msg = error instanceof Error ? error.message : "Erro ao recuperar evolução.";
        if (source === "main") {
          setIsProcessing(false);
          setState("initial");
          toast.error(msg);
        } else {
          setIsProcessingAdditional(false);
          toast.error(msg);
        }
      } finally {
        setIsRecoveringJob(false);
        if (ownedController && recoveryAbortRef.current === ownedController) {
          recoveryAbortRef.current = null;
        }
      }
    },
    [applyAdditionalEvolutionFromApi, applyMainEvolutionFromApi],
  );

  useEffect(() => {
    let recoverJobId = searchParams.get("recoverJobId");
    if (!recoverJobId && typeof window !== "undefined") {
      recoverJobId = new URLSearchParams(window.location.search).get("recoverJobId");
    }

    const pending = recoverJobId ? null : loadPendingEvolutionJob();
    const jobId = recoverJobId ?? pending?.jobId;
    if (!jobId) return;

    const source: EvolutionPendingJobSource =
      recoverJobId != null ? "main" : (pending?.source ?? "main");

    if (recoverJobId) {
      savePendingEvolutionJob({
        jobId: recoverJobId,
        createdAt: pending?.createdAt ?? new Date().toISOString(),
        patientId: activePatientId ?? linkedPatientIdRef.current,
        source: "main",
      });
    }

    const ac = new AbortController();
    void resumeEvolutionJob(jobId, source, ac.signal);

    return () => {
      ac.abort();
    };
  }, [resumeEvolutionJob, searchParams, activePatientId]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== "visible") return;
      const pending = loadPendingEvolutionJob();
      if (!pending) return;
      if (isProcessing || isProcessingAdditional) return;
      void resolveEvolutionJobResult(pending.jobId)
        .then((result) => {
          dismissEvolutionJobId(pending.jobId);
          clearPendingEvolutionJob();
          if (pending.source === "main") {
            applyMainEvolutionFromApi(result as EvolutionApiSuccess);
          } else {
            applyAdditionalEvolutionFromApi(result as EvolutionApiSuccess);
          }
          toast.success("Evolução recuperada!");
        })
        .catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [isProcessing, isProcessingAdditional, applyMainEvolutionFromApi, applyAdditionalEvolutionFromApi]);

  const cancelProcessing = () => {
    userCancelledProcessingRef.current = true;
    processAbortRef.current?.abort();
    recoveryAbortRef.current?.abort();
    processAbortRef.current = null;
    recoveryAbortRef.current = null;
    clearPendingEvolutionJob();
    setRecoverableJobId(null);
    evolutionUploadToastDismiss(EVOLUTION_UPLOAD_TOAST_MAIN);
    setIsProcessing(false);
    setIsExamsOnlyMode(false);
    setState("initial");
    toast.info("Processamento cancelado", {
      description: "Você pode gravar de novo quando quiser.",
    });
  };

  const applyContinuationDraft = (draft: EvolutionCopyDraft, goToForm: boolean) => {
    const { professionalActions, patientHandout, medicationsAndSupplements } =
      ensureEvolutionCopyDraftArtifacts(draft);
    clinicalContinuationRef.current = buildClinicalContinuationExistingContent(draft);
    continuationDraftRef.current = draft;
    setPatientData((prev) => ({
      ...prev,
      queixa: draft.queixa?.trim() || prev.queixa || "",
      conduta: draft.conduta?.trim() || prev.conduta || "",
      diagnostico: draft.diagnostico?.trim() || prev.diagnostico || "",
    }));
    evolutionExtrasRef.current = {
      clinicalMeta: draft.clinicalMeta,
      professionalActions,
      patientHandout,
      medicationsAndSupplements,
    };
    setReviewProfessionalActions(professionalActions);
    setReviewPatientHandout(patientHandout);
    setReviewMedicationsAndSupplements(medicationsAndSupplements);
    if (goToForm) {
      setTranscription(draft.content ?? "");
      setExamsText(draft.examsAnalysis ?? "");
      setStep("form");
      setState("review");
    }
  };

  const selectExistingPatient = async (hit: EvolutionPatientSearchHit) => {
    setExistingPatientBusy(true);
    try {
      const [prefill, draftRes] = await Promise.all([
        getPatientNewEvolutionPrefill(hit.id),
        getLastEvolutionCopyDraft(hit.id),
      ]);
      if (!prefill.success || !prefill.data) {
        toast.error(prefill.success ? "Paciente inválido." : prefill.error);
        return;
      }
      if (!draftRes.success) {
        toast.error(draftRes.error);
        return;
      }
      const data = prefill.data;
      cameFromPatientPage.current = true;
      setLinkedToExistingPatient(true);
      linkedPatientIdRef.current = data.patientId;
      setActivePatientId(data.patientId);
      setPendingPlanSessionCount(data.pendingPlanSessionCount ?? 0);
      setActivePlanServiceName(data.activePlanServiceName ?? null);
      setPatientData((prev) => ({
        ...prev,
        nome: data.name,
        dataNascimento: data.dateOfBirth || prev.dataNascimento,
        idade:
          ageLabelFromBirthAndAttendance(
            data.dateOfBirth || prev.dataNascimento,
            prev.dataAtendimento,
          ) ||
          data.age ||
          prev.idade,
        diagnostico: data.diagnosis || prev.diagnostico,
        telefone: data.phone || prev.telefone,
        nomePai: data.fatherName || prev.nomePai,
        nomeMae: data.motherName || prev.nomeMae,
        nomeAcompanhante: data.companionName || prev.nomeAcompanhante,
        telefoneAcompanhante: data.companionPhone || prev.telefoneAcompanhante,
      }));
      const draft = draftRes.data;
      if (draft) {
        applyContinuationDraft(draft, false);
        setExistingPatientChip({
          name: data.name,
          detail: `O áudio e os anexos serão integrados ao texto da última evolução (${draft.dateLabel}), só com o que for novo. Ao salvar, isso vira a nova evolução deste paciente.`,
        });
        toast.success(`${data.name} selecionado. A gravação será integrada à última evolução.`);
      } else {
        clinicalContinuationRef.current = "";
        continuationDraftRef.current = null;
        setExistingPatientChip({
          name: data.name,
          detail: "Ainda não há evolução anterior. Esta gravação será a primeira.",
        });
        toast.success(`${data.name} selecionado. Esta será a primeira evolução.`);
      }
    } finally {
      setExistingPatientBusy(false);
    }
  };

  const clearExistingPatient = () => {
    clinicalContinuationRef.current = "";
    continuationDraftRef.current = null;
    setExistingPatientChip(null);
    cameFromPatientPage.current = false;
    setLinkedToExistingPatient(false);
    linkedPatientIdRef.current = null;
    setActivePatientId(null);
    setPendingPlanSessionCount(0);
    setActivePlanServiceName(null);
    setPatientData((prev) => ({
      ...prev,
      nome: "",
      idade: "",
      dataNascimento: "",
      queixa: "",
      diagnostico: "",
      conduta: "",
      ...emptyContactsForm(),
    }));
  };

  const appendClinicalContinuation = (formData: FormData, preferredText?: string) => {
    const existing = (preferredText ?? clinicalContinuationRef.current).trim();
    if (!existing) return;
    formData.append("existingContent", existing);
    formData.append("mergeMode", "true");
    formData.append("clinicalContinuation", "true");
  };

  const processAudio = async (audioBlob: Blob, audioDurationSec?: number) => {
    userCancelledProcessingRef.current = false;
    setIsExamsOnlyMode(false);
    processAbortRef.current?.abort();
    dismissAllEvolutionUploadToasts();
    const abortController = new AbortController();
    processAbortRef.current = abortController;
    const { signal } = abortController;
    const uploadLabel = "Enviando áudio…";
    try {
      evolutionUploadToastStart(EVOLUTION_UPLOAD_TOAST_MAIN, uploadLabel);

      const uploaded = await uploadEvolutionAudioBlob(audioBlob, {
        signal,
        onProgress: (pct) => {
          evolutionUploadToastProgress(EVOLUTION_UPLOAD_TOAST_MAIN, uploadLabel, pct);
        },
      });
      evolutionUploadToastDismiss(EVOLUTION_UPLOAD_TOAST_MAIN);

      const formData = new FormData();
      formData.append("audioStoragePath", uploaded.storagePath);
      formData.append("audioSizeBytes", String(uploaded.sizeBytes));
      if (typeof audioDurationSec === "number" && audioDurationSec > 0) {
        formData.append("audioDurationSec", String(audioDurationSec));
      }

      // Adicionar arquivos de exame ao FormData
      examFiles.forEach((file) => {
        formData.append('examFiles', file);
      });
      appendClinicalContinuation(formData);

      // Enviar via API route usando FormData (sem header Content-Type - navegador define boundary automaticamente)
      const response = await fetch('/api/evolution', {
        method: 'POST',
        body: formData,
        signal,
      });

      if (signal.aborted) return;

      if (response.status === 202) {
        const queued = await response.json();
        const jobId = queued?.jobId;
        if (!jobId) {
          throw new Error("Job assíncrono não retornou identificador.");
        }
        savePendingEvolutionJob({
          jobId,
          createdAt: new Date().toISOString(),
          patientId: activePatientId ?? linkedPatientIdRef.current,
          source: "main",
        });
        setRecoverableJobId(null);
        toast.info("Áudio longo enviado", {
          description: "Processando em segundo plano. Mantenha esta aba aberta ou use «Recuperar evolução» se sair.",
        });
        const asyncResult = (await pollEvolutionJobUntilDone(jobId, signal)) as EvolutionApiSuccess;
        if (signal.aborted) return;
        clearPendingEvolutionJob();
        dismissEvolutionJobId(jobId);
        applyMainEvolutionFromApi(asyncResult);
        return;
      }
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao processar evolução');
      }
      
      const data = await response.json();

      // Verificar se houve erro
      if ('error' in data) {
        alert(`Erro: ${data.error}`);
        setIsProcessing(false);
        setState("initial");
        return;
      }

      requireEvolutionTranscription(data as EvolutionApiSuccess);
      clearPendingEvolutionJob();

      // Preencher automaticamente os campos estruturados
      // Se veio da página de um paciente, preservar nome/idade/diagnóstico já preenchidos
      setPatientData(prev => ({
        ...prev,
        nome: (cameFromPatientPage.current && prev.nome) ? prev.nome : (data.nome || prev.nome),
        idade: (cameFromPatientPage.current && prev.idade) ? prev.idade : (data.idade || prev.idade),
        dataAtendimento: normalizeDateToPtBr(data.dataAtendimento) || prev.dataAtendimento,
        queixa: data.queixa || prev.queixa,
        diagnostico: (cameFromPatientPage.current && prev.diagnostico) ? prev.diagnostico : (data.diagnostico || prev.diagnostico),
        conduta: data.conduta || prev.conduta,
        ...contactsFromEvolutionApi(prev, data),
      }));
      
      // Preencher transcrição técnica (evolução)
      setTranscription(evolutionTranscriptionFromApi(data as EvolutionApiSuccess));
      
      // Preencher análise de exames (separado)
      setExamsText(data.examsAnalysis || "");

      evolutionExtrasRef.current = applyEvolutionArtifactsFromApi(
      data,
      evolutionExtrasRef.current,
      Boolean(clinicalContinuationRef.current.trim() || continuationDraftRef.current),
    );
      if (data.requiresClinicalReview) {
        evolutionExtrasRef.current.requiresClinicalReview = true;
      }
      syncReviewArtifactsFromExtras();
      syncFinancialSuggestionFromApi(data as EvolutionApiSuccess);
      notifyGroundingWarnings(data);
      
      setIsProcessing(false);
      setState("review");
      setStep('form'); // Sincronizar estado visual: mudar para tela de formulário
      
      // Verificar se há pacientes com nomes similares (apenas para novos pacientes)
      const nomeFinal = (cameFromPatientPage.current && patientData.nome) ? patientData.nome : (data.nome || patientData.nome);
      void checkSimilarPatients(nomeFinal);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        evolutionUploadToastDismiss(EVOLUTION_UPLOAD_TOAST_MAIN);
        return;
      }
      console.error(error);
      if (isEvolutionPollTimeoutError(error)) {
        setRecoverableJobId(error.jobId);
        setRecoverableJobSource("main");
        setIsProcessing(false);
        setState("initial");
        toast.warning("Ainda processando no servidor", {
          description:
            "O tempo de espera deste navegador acabou (~20 min), mas o áudio pode continuar na fila. Toque em «Recuperar evolução» abaixo ou recarregue esta página.",
          duration: 16_000,
        });
        return;
      }
      clearPendingEvolutionJob();
      const msg =
        error instanceof Error ? error.message : "Erro ao processar áudio.";
      const uploadHint = describeEvolutionUploadFailure(error);
      toast.error(msg, {
        description: uploadHint ?? EVOLUTION_PROCESSING_FAILURE_HINT,
        duration: 12_000,
      });
      setIsProcessing(false);
      setState("initial");
    } finally {
      evolutionUploadToastDismiss(EVOLUTION_UPLOAD_TOAST_MAIN);
      if (processAbortRef.current === abortController) {
        processAbortRef.current = null;
      }
    }
  };
  
  // Função para processar apenas com exames (sem áudio)
  const processExamsOnly = async () => {
    if (examFiles.length === 0) {
      toast.error("Nenhum arquivo anexado", {
        description: "Anexe pelo menos um exame ou laudo para continuar.",
      });
      return;
    }
    
    setIsProcessing(true);
    setIsExamsOnlyMode(true); // Marcar que estamos no modo apenas exames
    setState("processing");
    
    try {
      // Criar FormData apenas com os arquivos de exame (sem áudio)
      const formData = new FormData();
      
      // Adicionar arquivos de exame ao FormData
      examFiles.forEach((file) => {
        formData.append('examFiles', file);
      });
      appendClinicalContinuation(formData);

      // Enviar via API route usando FormData
      const response = await fetch('/api/evolution', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao processar exames');
      }
      
      const data = await response.json();

      // Verificar se houve erro
      if ('error' in data) {
        toast.error("Erro ao processar", {
          description: data.error,
        });
        setIsProcessing(false);
        setIsExamsOnlyMode(false);
        setState("initial");
        return;
      }

      // Preencher automaticamente os campos estruturados
      // Se veio da página de um paciente, preservar nome/idade/diagnóstico já preenchidos
      setPatientData(prev => ({
        ...prev,
        nome: (cameFromPatientPage.current && prev.nome) ? prev.nome : (data.nome || prev.nome),
        idade: (cameFromPatientPage.current && prev.idade) ? prev.idade : (data.idade || prev.idade),
        dataAtendimento: normalizeDateToPtBr(data.dataAtendimento) || prev.dataAtendimento,
        queixa: data.queixa || prev.queixa,
        diagnostico: (cameFromPatientPage.current && prev.diagnostico) ? prev.diagnostico : (data.diagnostico || prev.diagnostico),
        conduta: data.conduta || prev.conduta,
        ...contactsFromEvolutionApi(prev, data),
      }));
      
      // Preencher transcrição técnica (evolução baseada nos exames)
      setTranscription(data.technicalTranscription || data.transcricao_corrigida || "");
      
      // Preencher análise de exames (separado)
      setExamsText(data.examsAnalysis || "");

      evolutionExtrasRef.current = applyEvolutionArtifactsFromApi(
      data,
      evolutionExtrasRef.current,
      Boolean(clinicalContinuationRef.current.trim() || continuationDraftRef.current),
    );
      syncReviewArtifactsFromExtras();
      syncFinancialSuggestionFromApi(data as EvolutionApiSuccess);
      notifyGroundingWarnings(data);
      
      setIsProcessing(false);
      setState("review");
      setStep('form'); // Mudar para tela de formulário
      
      // Verificar se há pacientes com nomes similares (apenas para novos pacientes)
      const nomeFinal = (cameFromPatientPage.current && patientData.nome) ? patientData.nome : (data.nome || patientData.nome);
      void checkSimilarPatients(nomeFinal);
      
      toast.success("Exames processados!", {
        description: "A IA analisou os arquivos anexados e gerou a evolução.",
      });
    } catch (error) {
      console.error(error);
      toast.error("Erro ao processar exames", {
        description: "Tente novamente.",
      });
      setIsProcessing(false);
      setIsExamsOnlyMode(false);
      setState("initial");
    }
  };

  // ========== FUNÇÕES DO FLUXO INVERSO (PÁGINA DE EDIÇÃO) ==========
  
  // Iniciar gravação de áudio adicional na página de edição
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

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((track) => track.stop());
        if (discardAdditionalRecordingRef.current) {
          discardAdditionalRecordingRef.current = false;
          setAdditionalAudioRecorder(null);
          setAdditionalRecognition(null);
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
        if (audioBlob.size === 0) {
          toast.error("Nenhum áudio captado. Tente gravar de novo.");
          setIsAddingAudio(false);
          setIsProcessingAdditional(false);
          return;
        }
        void processAdditionalAudio(audioBlob, lastAdditionalRecordingDurationSecRef.current || undefined);
      };

      startMediaRecorder(recorder);
      setAdditionalAudioRecorder(recorder);

      // Timer com auto-stop no limite do plano
      recordingSecondsRef.current = 0;
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        recordingSecondsRef.current += 1;
        const elapsed = recordingSecondsRef.current;
        setRecordingSeconds(elapsed);
        if (elapsed >= maxAudioSecondsRef.current) {
          lastAdditionalRecordingDurationSecRef.current = elapsed;
          recorder.stop();
          clearRecordingTimer();
          setAdditionalRecordingPaused(false);
          setIsAddingAudio(false);
          setIsProcessingAdditional(true);
          toast.warning("Limite de gravação atingido", {
            description: `Seu plano permite até ${formatAudioLimitPhraseFromSeconds(maxAudioSecondsRef.current)} de áudio.`,
          });
          setUpgradeLimitPdfGenerated(false);
          setUpgradeLimitKind("audio");
        }
      }, 1000);
      
      if (typeof window !== "undefined") {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRecognition) {
          const recognitionInstance = new SpeechRecognition() as SpeechRecognition;
          recognitionInstance.continuous = true;
          recognitionInstance.interimResults = true;
          recognitionInstance.lang = "pt-BR";

          recognitionInstance.onresult = (event: SpeechRecognitionEvent) => {
            let interimTranscript = "";
            let finalTranscript = additionalFinalTranscriptRef.current;

            for (let i = event.resultIndex; i < event.results.length; i++) {
              const transcript = event.results[i][0].transcript;
              if (event.results[i].isFinal) {
                finalTranscript += transcript + " ";
              } else {
                interimTranscript += transcript;
              }
            }

            additionalFinalTranscriptRef.current = finalTranscript;
            setAdditionalRawTranscription(finalTranscript + interimTranscript);
          };

          recognitionInstance.onerror = (event: SpeechRecognitionErrorEvent) => {
            console.error("Erro no reconhecimento de voz (áudio adicional):", event.error);
            if (!allowAdditionalLiveSpeechRef.current) return;
            const code = event.error;
            if (code !== "network" && code !== "aborted") return;
            if (additionalLiveSpeechNetworkRetriesRef.current >= 5) {
              toast.warning("Transcrição ao vivo (adicional): serviço indisponível.", {
                description: "A gravação continua; o áudio enviado à IA não depende disto.",
                duration: 8000,
              });
              return;
            }
            additionalLiveSpeechNetworkRetriesRef.current += 1;
            window.setTimeout(() => {
              if (!allowAdditionalLiveSpeechRef.current) return;
              try {
                recognitionInstance.start();
              } catch {
                /* */
              }
              toast.info("A retomar transcrição ao vivo…", { duration: 2500 });
            }, 1200);
          };

          allowAdditionalLiveSpeechRef.current = true;
          additionalLiveSpeechNetworkRetriesRef.current = 0;
          recognitionInstance.start();
          setAdditionalRecognition(recognitionInstance);
        }
      }
      
      setIsAddingAudio(true);
    } catch (err) {
      toast.error("Erro ao acessar microfone", {
        description: "Verifique as permissões do navegador.",
      });
    }
  };

  const stopAdditionalRecording = async () => {
    allowAdditionalLiveSpeechRef.current = false;
    lastAdditionalRecordingDurationSecRef.current = recordingSecondsRef.current;
    setAdditionalRecordingPaused(false);
    clearRecordingTimer();
    if (additionalRecognition) {
      try {
        additionalRecognition.stop();
      } catch {
        /* já parado */
      }
    }
    const rec = additionalAudioRecorder;
    if (!rec) return;
    setIsAddingAudio(false);
    setIsProcessingAdditional(true);
    const stopped = await stopMediaRecorderSafely(rec);
    if (!stopped) {
      setAdditionalAudioRecorder(null);
      setIsProcessingAdditional(false);
      toast.error("Não foi possível finalizar a gravação.", {
        description: "Tente gravar de novo.",
      });
    }
  };

  const pauseAdditionalRecording = () => {
    const rec = additionalAudioRecorder;
    if (!rec || rec.state !== "recording") return;
    if (!isMediaRecorderPauseSupported(rec)) {
      toast.error("Pausa não é suportada neste dispositivo.", {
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
    allowAdditionalLiveSpeechRef.current = false;
    if (additionalRecognition) {
      try {
        additionalRecognition.stop();
      } catch {
        /* */
      }
    }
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
      setRecordingSeconds(elapsed);
      if (elapsed >= maxAudioSecondsRef.current) {
        lastAdditionalRecordingDurationSecRef.current = elapsed;
        rec.stop();
        clearRecordingTimer();
        setAdditionalRecordingPaused(false);
        setIsAddingAudio(false);
        setIsProcessingAdditional(true);
        toast.warning("Limite de gravação atingido", {
          description: `Seu plano permite até ${formatAudioLimitPhraseFromSeconds(maxAudioSecondsRef.current)} de áudio.`,
        });
        setUpgradeLimitPdfGenerated(false);
        setUpgradeLimitKind("audio");
      }
    }, 1000);
    allowAdditionalLiveSpeechRef.current = true;
    additionalLiveSpeechNetworkRetriesRef.current = 0;
    if (additionalRecognition) {
      try {
        additionalRecognition.start();
      } catch {
        /* */
      }
    }
    setAdditionalRecordingPaused(false);
  };

  const discardAdditionalRecording = async () => {
    allowAdditionalLiveSpeechRef.current = false;
    clearRecordingTimer();
    if (additionalRecognition) {
      try {
        additionalRecognition.stop();
      } catch {
        /* já parado */
      }
    }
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
      setAdditionalRecognition(null);
      setAdditionalRawTranscription("");
      additionalFinalTranscriptRef.current = "";
      setIsAddingAudio(false);
      setIsProcessingAdditional(false);
      return;
    }
    discardAdditionalRecordingRef.current = true;
    const stopped = await stopMediaRecorderSafely(rec);
    if (!stopped) {
      discardAdditionalRecordingRef.current = false;
      setAdditionalAudioRecorder(null);
      setAdditionalRecognition(null);
      setAdditionalRecordingPaused(false);
      setAdditionalRawTranscription("");
      additionalFinalTranscriptRef.current = "";
      setIsAddingAudio(false);
      setIsProcessingAdditional(false);
    }
    toast.info("Gravação interrompida", {
      description: "O áudio adicional foi descartado.",
    });
  };

  // Processar áudio adicional e mesclar com texto existente
  const processAdditionalAudio = async (audioBlob: Blob, audioDurationSec?: number) => {
    evolutionUploadToastDismiss(EVOLUTION_UPLOAD_TOAST_MAIN);
    const uploadLabel = "Enviando áudio adicional…";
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
      appendClinicalContinuation(formData, transcription || clinicalContinuationRef.current);
      if (typeof audioDurationSec === "number" && audioDurationSec > 0) {
        formData.append("audioDurationSec", String(audioDurationSec));
      }
      
      const response = await fetch('/api/evolution', {
        method: 'POST',
        body: formData,
      });

      if (response.status === 202) {
        const queued = await response.json();
        const jobId = queued?.jobId;
        if (!jobId) {
          throw new Error("Job assíncrono não retornou identificador.");
        }
        savePendingEvolutionJob({
          jobId,
          createdAt: new Date().toISOString(),
          patientId: activePatientId ?? linkedPatientIdRef.current,
          source: "additional",
        });
        toast.info("Áudio adicional longo enviado", {
          description: "Processando em segundo plano. Mantenha esta aba aberta ou use «Recuperar evolução».",
        });
        const data = (await pollEvolutionJobUntilDone(jobId)) as EvolutionApiSuccess;
        clearPendingEvolutionJob();
        applyAdditionalEvolutionFromApi(data);
        toast.success("Áudio processado!", {
          description: "As informações foram adicionadas à evolução.",
        });
        return;
      }
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao processar áudio adicional');
      }
      
      const data = await response.json();
      requireEvolutionTranscription(data as EvolutionApiSuccess);

      // Mesclar dados do paciente (não sobrescrever se já existir)
      setPatientData(prev => ({
        ...prev,
        nome: prev.nome || data.nome || "",
        idade: prev.idade || data.idade || "",
        dataAtendimento: normalizeDateToPtBr(data.dataAtendimento) || prev.dataAtendimento,
        queixa: prev.queixa || data.queixa || "",
        diagnostico: prev.diagnostico || data.diagnostico || "",
        conduta: prev.conduta || data.conduta || "",
        ...contactsFromEvolutionApi(prev, data),
      }));
      
      // Mesclar transcrição (adicionar ao existente)
      const newTranscription = evolutionTranscriptionFromApi(data as EvolutionApiSuccess);
      if (newTranscription) {
        setTranscription((prev) => {
          if (!prev?.trim()) return newTranscription;
          // Se o modelo devolveu o texto completo mesclado, substitui (evita duplicação).
          const prevHead = prev.trim().slice(0, 180);
          if (prevHead && newTranscription.includes(prevHead)) {
            return newTranscription;
          }
          // Fallback: quando vier apenas o delta, mantém comportamento de append.
          return `${prev}\n\n--- Informações adicionais (áudio) ---\n\n${newTranscription}`;
        });
      }

      evolutionExtrasRef.current = applyEvolutionArtifactsFromApi(
        data,
        evolutionExtrasRef.current,
        Boolean(clinicalContinuationRef.current.trim() || continuationDraftRef.current),
      );
      if (data.requiresClinicalReview) {
        evolutionExtrasRef.current.requiresClinicalReview = true;
      }
      syncReviewArtifactsFromExtras();
      syncFinancialSuggestionFromApi(data as EvolutionApiSuccess);
      notifyGroundingWarnings(data);
      
      setAdditionalRawTranscription("");
      toast.success("Áudio processado!", {
        description: "As informações foram adicionadas à evolução.",
      });
    } catch (error) {
      console.error(error);
      if (isEvolutionPollTimeoutError(error)) {
        setRecoverableJobId(error.jobId);
        setRecoverableJobSource("additional");
        toast.warning("Áudio adicional ainda em processamento", {
          description: "Use «Recuperar evolução» quando o servidor terminar.",
          duration: 14_000,
        });
        return;
      }
      clearPendingEvolutionJob();
      const msg =
        error instanceof Error ? error.message : "Erro ao processar áudio adicional";
      toast.error(msg, {
        description:
          describeEvolutionUploadFailure(error) ?? EVOLUTION_PROCESSING_FAILURE_HINT,
        duration: 12_000,
      });
    } finally {
      evolutionUploadToastDismiss(EVOLUTION_UPLOAD_TOAST_ADDITIONAL);
      setIsProcessingAdditional(false);
    }
  };

  // Upload de arquivos adicionais na página de edição
  const handleAdditionalExamUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const list = event.target.files;
    if (!list?.length) return;
    const picked = Array.from(list);
    if (picked.length === 0) return;

    const currentCount = additionalExamFiles.length;
    if (currentCount + picked.length > 3) {
      toast.error("Limite de 3 arquivos excedido");
      event.target.value = "";
      return;
    }

    setAdditionalExamFiles((prev) => [...prev, ...picked]);
    setAttachFileInputKey((k) => k + 1);
    event.target.value = "";
  };

  // Remover arquivo adicional
  const handleRemoveAdditionalExam = (index: number) => {
    setAdditionalExamFiles(prev => prev.filter((_, i) => i !== index));
  };

  // Processar exames adicionais e mesclar com texto existente
  const processAdditionalExams = async () => {
    if (additionalExamFiles.length === 0) {
      toast.error("Nenhum arquivo anexado");
      return;
    }
    
    setIsProcessingAdditional(true);
    
    try {
      const formData = new FormData();
      additionalExamFiles.forEach((file) => {
        formData.append('examFiles', file);
      });
      appendClinicalContinuation(formData, transcription || clinicalContinuationRef.current);
      
      const response = await fetch('/api/evolution', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao processar exames');
      }
      
      const data = await response.json();

      // Mesclar dados do paciente
      setPatientData(prev => ({
        ...prev,
        nome: prev.nome || data.nome || "",
        idade: prev.idade || data.idade || "",
        dataAtendimento: normalizeDateToPtBr(data.dataAtendimento) || prev.dataAtendimento,
        queixa: prev.queixa || data.queixa || "",
        diagnostico: prev.diagnostico || data.diagnostico || "",
        conduta: prev.conduta || data.conduta || "",
        ...contactsFromEvolutionApi(prev, data),
      }));
      
      const mergeChunks: string[] = [];
      const mergeSeen = new Set<string>();
      for (const key of ["examsAnalysis", "technicalTranscription", "transcricao_corrigida"] as const) {
        const raw = data[key];
        const s = typeof raw === "string" ? raw.trim() : "";
        if (s.length > 0 && !mergeSeen.has(s)) {
          mergeSeen.add(s);
          mergeChunks.push(s);
        }
      }
      const newExamsText = mergeChunks.join("\n\n");
      if (newExamsText) {
        setExamsText(prev => {
          if (!prev) return newExamsText;
          return prev + "\n\n--- Exames adicionais ---\n\n" + newExamsText;
        });
      }

      evolutionExtrasRef.current = applyEvolutionArtifactsFromApi(
        data,
        evolutionExtrasRef.current,
        Boolean(clinicalContinuationRef.current.trim() || continuationDraftRef.current),
      );
      if (data.requiresClinicalReview) {
        evolutionExtrasRef.current.requiresClinicalReview = true;
      }
      syncReviewArtifactsFromExtras();
      syncFinancialSuggestionFromApi(data as EvolutionApiSuccess);
      notifyGroundingWarnings(data);
      
      setAdditionalExamFiles([]);
      toast.success("Exames processados!", {
        description: "As informações foram adicionadas à evolução.",
      });
    } catch (error) {
      console.error(error);
      toast.error("Erro ao processar exames");
    } finally {
      setIsProcessingAdditional(false);
    }
  };

  // Revisar texto existente com IA
  const reviseWithAI = async () => {
    if (!transcription && !patientData.nome) {
      toast.error("Nada para revisar", {
        description: "Escreva algo antes de pedir revisão da IA.",
      });
      return;
    }
    
    setIsRevisingWithAI(true);
    
    try {
      // Montar o conteúdo para revisão
      const contentToRevise = [
        patientData.nome && `Nome: ${patientData.nome}`,
        patientData.idade && `Idade: ${patientData.idade}`,
        patientData.queixa && `Queixa: ${patientData.queixa}`,
        patientData.diagnostico && `Diagnóstico: ${patientData.diagnostico}`,
        patientData.conduta && `Conduta: ${patientData.conduta}`,
        transcription && `\nEvolução:\n${transcription}`,
        examsText && `\nExames:\n${examsText}`,
      ]
        .filter(Boolean)
        .join("\n")
        .trim();
      
      const formData = new FormData();
      formData.append('revisionContent', contentToRevise);
      formData.append('revisionMode', 'true');
      
      const response = await fetch('/api/evolution', {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Erro ao revisar');
      }
      
      const data = await response.json();

      // Atualizar campos com a revisão da IA
      if (data.nome) setPatientData(prev => ({ ...prev, nome: data.nome }));
      if (data.idade) setPatientData(prev => ({ ...prev, idade: data.idade }));
      if (data.queixa) setPatientData(prev => ({ ...prev, queixa: data.queixa }));
      if (data.diagnostico) setPatientData(prev => ({ ...prev, diagnostico: data.diagnostico }));
      if (data.conduta) setPatientData(prev => ({ ...prev, conduta: data.conduta }));
      setPatientData((prev) => ({ ...prev, ...contactsFromEvolutionApi(prev, data) }));
      const revisedDate = normalizeDateToPtBr(data.dataAtendimento);
      if (revisedDate) setPatientData(prev => ({ ...prev, dataAtendimento: revisedDate }));
      
      if (data.technicalTranscription) {
        setTranscription(data.technicalTranscription);
      }
      
      if (data.examsAnalysis) {
        setExamsText(data.examsAnalysis);
      }

      evolutionExtrasRef.current = applyEvolutionArtifactsFromApi(
      data,
      evolutionExtrasRef.current,
      Boolean(clinicalContinuationRef.current.trim() || continuationDraftRef.current),
    );
      if (data.requiresClinicalReview) {
        evolutionExtrasRef.current.requiresClinicalReview = true;
      }
      syncReviewArtifactsFromExtras();
      syncFinancialSuggestionFromApi(data as EvolutionApiSuccess);
      notifyGroundingWarnings(data);
      
      toast.success("Texto revisado!", {
        description: "A IA organizou as informações e extraiu pontos de ação e orientações ao paciente quando havia base no texto.",
      });
    } catch (error) {
      console.error(error);
      toast.error("Erro ao revisar com IA");
    } finally {
      setIsRevisingWithAI(false);
    }
  };

  const handleGeneratePDF = async () => {
    if (requiresClinicalReview && !clinicalReviewAcknowledged) {
      toast.error("Revise diagnóstico e conduta antes de salvar", {
        description:
          "A IA citou termos clínicos sem base no relato. Confirme a revisão para continuar.",
        duration: 10_000,
      });
      return;
    }
    setIsUploading(true);
   
    try {
      let examAttachments:
        | { base64: string; mimeType: string; fileName: string }[]
        | undefined;
      if (examFiles.length > 0) {
        examAttachments = await Promise.all(
          examFiles.map(async (f) => {
            const buf = await f.arrayBuffer();
            let mimeType = f.type || "application/octet-stream";
            if (!mimeType || mimeType === "application/octet-stream") {
              const n = f.name.toLowerCase();
              if (n.endsWith(".pdf")) mimeType = "application/pdf";
              else if (n.endsWith(".png")) mimeType = "image/png";
              else if (n.endsWith(".webp")) mimeType = "image/webp";
              else if (n.endsWith(".gif")) mimeType = "image/gif";
              else if (n.endsWith(".jpg") || n.endsWith(".jpeg"))
                mimeType = "image/jpeg";
              else mimeType = "image/jpeg";
            }
            return {
              base64: arrayBufferToBase64(buf),
              mimeType,
              fileName: f.name,
            };
          })
        );
      }

      const {
        professionalActions: profToSave,
        patientHandout: handoutToSave,
        medicationsAndSupplements: medsToSave,
      } = evolutionArtifactsForPersistence(
        reviewProfessionalActions,
        reviewPatientHandout,
        reviewMedicationsAndSupplements,
      );
      evolutionExtrasRef.current = {
        ...evolutionExtrasRef.current,
        professionalActions: profToSave,
        patientHandout: handoutToSave,
        medicationsAndSupplements: medsToSave,
      };

      const deferAutomaticSessionConsumption = Boolean(
        acceptFinancialSuggestion &&
          financialServiceSuggestion &&
          !financialServiceSuggestion.catalogMissing &&
          financialServiceSuggestion.thisVisitIsPlanSession &&
          !appointmentBootstrap,
      );

      // Chamar Server Action para gerar PDF
      const result = await generatePDF({
        nome: patientData.nome,
        idade: patientData.idade,
        dataNascimento: patientData.dataNascimento || undefined,
        queixa: patientData.queixa,
        diagnostico: patientData.diagnostico,
        conduta: patientData.conduta,
        telefone: patientData.telefone || undefined,
        nomePai: patientData.nomePai || undefined,
        nomeMae: patientData.nomeMae || undefined,
        nomeAcompanhante: patientData.nomeAcompanhante || undefined,
        telefoneAcompanhante: patientData.telefoneAcompanhante || undefined,
        dataAtendimento: patientData.dataAtendimento,
        transcription: transcription,
        examsAnalysis: examsText || undefined, // Análise de exames (separada)
        clinicalReviewAcknowledged: requiresClinicalReview ? clinicalReviewAcknowledged : undefined,
        professionalName: professionalData.nome,
        profession: professionalData.profissao,
        councilType: professionalData.conselho,
        councilNumber: professionalData.numeroConselho,
        officeAddress: professionalData.officeAddress,
        phone: professionalData.phone,
        email: professionalData.email,
        logo: logo,
        linkedPatientId: linkedPatientIdRef.current || undefined,
        appointmentId: appointmentBootstrap?.appointmentId,
        examAttachments,
        clinicalMeta: requiresClinicalReview
          ? {
              ...(evolutionExtrasRef.current.clinicalMeta ?? {}),
              requiresClinicalReview: "1",
            }
          : evolutionExtrasRef.current.clinicalMeta,
        professionalActions: profToSave,
        patientHandout: handoutToSave,
        medicationsAndSupplements: medsToSave,
        deferAutomaticSessionConsumption,
      });

      if (!result.success || !result.pdfBase64 || !result.fileName) {
        toast.error(`Erro ao gerar PDF: ${result.error || 'Erro desconhecido'}`);
        setIsUploading(false);
        return;
      }

      if (result.patientId) {
        setSavedPatientIdForNav(result.patientId);
      }

      let sessionConsumedViaPurchase = false;
      let sessionConsumption: EvolutionSessionConsumptionSummary | null =
        result.sessionConsumption ?? null;
      if (
        acceptFinancialSuggestion &&
        financialServiceSuggestion &&
        !financialServiceSuggestion.catalogMissing &&
        financialServiceSuggestion.serviceId &&
        !appointmentBootstrap &&
        result.evolutionSaved &&
        result.evolutionId &&
        result.patientId
      ) {
        const priceCents = rawMoneyToCents(suggestedPriceRaw);
        if (priceCents == null || priceCents <= 0) {
          toast.warning(
            "Evolução salva, mas o serviço não foi vinculado porque o valor é inválido.",
          );
        } else {
          const attendanceIso =
            ptBrToIsoDate(patientData.dataAtendimento) || todayIso;
          const shouldConsumeFirstSession = Boolean(
            financialServiceSuggestion.thisVisitIsPlanSession,
          );
          const purchaseResult = await createPatientPurchase({
            patientId: result.patientId,
            professionalServiceId: financialServiceSuggestion.serviceId,
            type: suggestedPurchaseType,
            sessionCountTotal:
              suggestedPurchaseType === "PACKAGE"
                ? Number(suggestedSessionCount) || 0
                : 1,
            agreedPriceCents: priceCents,
            registerIncomePayment: registerEvolutionPayment,
            paymentMethod: registerEvolutionPayment
              ? (suggestedPaymentMethod as FinancialTransactionMethod)
              : undefined,
            paymentOccurredAt: registerEvolutionPayment
              ? new Date(`${attendanceIso}T12:00:00`)
              : undefined,
            paymentDescription: registerEvolutionPayment
              ? `Recebimento vinculado na Nova Evolução (${METHOD_PT[suggestedPaymentMethod]})`
              : undefined,
            notes: "Serviço/plano identificado e confirmado durante a Nova Evolução.",
            idempotencyKey: `evolution-sale:${result.evolutionId}`,
            evolutionId: result.evolutionId,
            ...(shouldConsumeFirstSession
              ? { consumeFirstSessionAt: new Date(`${attendanceIso}T12:00:00`) }
              : {}),
          });
          if (purchaseResult.success) {
            sessionConsumedViaPurchase =
              purchaseResult.data?.firstSessionConsumed === true;
            const consumed = sessionConsumedViaPurchase;
            toast.success(
              registerEvolutionPayment
                ? suggestedPurchaseType === "PACKAGE"
                  ? consumed
                    ? "Plano vinculado, 1ª sessão realizada e entrada no Consultório Financeiro."
                    : "Plano vinculado e entrada registrada no Consultório Financeiro."
                  : "Serviço vinculado e entrada registrada no Consultório Financeiro."
                : suggestedPurchaseType === "PACKAGE"
                  ? consumed
                    ? "Plano vinculado — 1ª sessão realizada (pagamento pendente no caixa)."
                    : "Plano vinculado (pagamento pendente — registre a entrada no Consultório Financeiro)."
                  : "Serviço vinculado (pagamento pendente no Consultório Financeiro).",
            );
            setAcceptFinancialSuggestion(false);
            dismissCommercialPlanReminder(result.patientId);
          } else {
            toast.warning("Evolução salva, mas o serviço não pôde ser vinculado.", {
              description: purchaseResult.error,
            });
          }
        }
      } else if (
        financialServiceSuggestion?.catalogMissing &&
        result.patientId
      ) {
        saveCommercialPlanReminder(result.patientId, {
          sessionCount: financialServiceSuggestion.sessionCount,
          purchaseType: financialServiceSuggestion.purchaseType,
          serviceNameHint: financialServiceSuggestion.serviceName,
          evidence: financialServiceSuggestion.commercialEvidence,
        });
      }

      // Se adiamos o consumo e a venda não debitou, retoma FIFO (idempotente).
      if (
        deferAutomaticSessionConsumption &&
        !sessionConsumedViaPurchase &&
        result.evolutionSaved &&
        result.evolutionId &&
        result.patientId
      ) {
        const resumed = await resumeDeferredEvolutionSessionConsumption({
          patientId: result.patientId,
          evolutionId: result.evolutionId,
          attendanceDate: patientData.dataAtendimento,
        });
        if (resumed.sessionConsumption) {
          sessionConsumption = resumed.sessionConsumption;
        }
      }

      if (sessionConsumption?.consumed) {
        setLastSessionConsumption(sessionConsumption);
        const sessionMsg = formatEvolutionSessionConsumptionMessage(sessionConsumption);
        const financeMsg = formatEvolutionFinanceFollowUp(sessionConsumption);
        if (sessionMsg && !sessionConsumedViaPurchase) {
          const nearEnd =
            sessionConsumption.pendingRemaining != null &&
            sessionConsumption.pendingRemaining <= 2 &&
            (sessionConsumption.sessionCount ?? 0) -
              sessionConsumption.pendingRemaining >=
              1;
          if (nearEnd) {
            toast.warning(sessionMsg, {
              description: financeMsg ?? undefined,
              duration: 12_000,
            });
          } else {
            toast.success(sessionMsg, {
              description: financeMsg ?? undefined,
              duration: 9000,
            });
          }
        }
      } else {
        setLastSessionConsumption(sessionConsumption);
        if (
          pendingPlanSessionCount > 0 &&
          result.evolutionSaved &&
          !sessionConsumedViaPurchase &&
          !appointmentBootstrap
        ) {
          toast.message("Evolução salva. Sessão do plano não foi baixada automaticamente.", {
            description:
              sessionConsumption?.reason ??
              "Confira Serviços/Fiscal na ficha do paciente ou use «Marcar realizada».",
            duration: 8000,
          });
        }
      }

      // Download só se a preferência do perfil estiver ativa.
      // Usa a rota que responde `Content-Disposition: attachment` (evita o
      // visualizador de PDF do browser, sobretudo no Safari/iOS/PWA).
      if (result.shouldDownloadPdf === true) {
        if (result.evolutionId) {
          triggerEvolutionPdfDownload(
            `/evolutions/${encodeURIComponent(result.evolutionId)}/pdf`,
          );
        } else {
          downloadPdfFromBase64(result.pdfBase64, result.fileName, result.pdfUrl);
        }
      }

      const emailTarget = professionalData.email?.trim();
      if (result.emailSent && emailTarget) {
        toast.success("Evolução salva e enviada por e-mail!", {
          description: result.shouldDownloadPdf
            ? `PDF baixado e enviado para ${emailTarget}`
            : `PDF enviado para ${emailTarget}`,
        });
      } else if (result.shouldDownloadPdf) {
        toast.success("Evolução salva!", {
          description: isIOSOrSafariPwa()
            ? "Abra o PDF na nova aba para guardar ou partilhar."
            : result.shouldEmailPdf
              ? "O PDF foi gerado e o download começou. O e-mail não pôde ser enviado agora."
              : "O PDF foi gerado e o download começou automaticamente.",
        });
      } else {
        toast.success("Evolução salva na pasta do paciente!", {
          description: result.shouldEmailPdf
            ? result.emailSent
              ? "Download automático desativado no Meu Perfil."
              : "Download automático desativado. O e-mail não pôde ser enviado agora."
            : "Download e e-mail automáticos estão desativados no Meu Perfil.",
        });
      }

      // Se a evolução não foi salva por limite do plano, mostrar modal de upgrade
      if (result.evolutionError && result.evolutionError.includes("Limite")) {
        const kind =
          detectPlanLimitKindFromError(result.evolutionError) ?? "evolutions";
        setUpgradeLimitPdfGenerated(true);
        setUpgradeLimitKind(kind);
        toast.warning("PDF gerado, mas o histórico não foi atualizado.", {
          description: result.evolutionError,
        });
      }

      if (result.evolutionSaved && appointmentBootstrap) {
        toast.success("Evolução salva e vinculada à marcação.", {
          description: appointmentBootstrap.slotLabel,
        });
      }

      // Mostrar card de sucesso com opções de navegação
      setShowEvolutionSuccessModal(true);
    } catch (error) {
      console.error("Erro ao gerar PDF:", error);
      toast.error("Erro ao gerar PDF", {
        description: "Tente novamente.",
      });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          {/* Barra de ações da página (Voltar global vive no DashboardSubnavChrome) */}
          {step !== 'recording' && (
            <div className="mb-4 flex w-full items-center justify-end px-4">
              <Link
                href="/dashboard/recording-tips"
                className="inline-flex items-center gap-1.5 text-sm text-primary hover:text-primary dark:text-primary dark:hover:text-primary/80 transition-colors"
              >
                <Lightbulb className="h-4 w-4" />
                <span className="hidden sm:inline">Dicas para a melhor gravação</span>
                <span className="sm:hidden">Dicas</span>
              </Link>
            </div>
          )}

          {appointmentBootstrap && (
            <AppointmentEvolutionContextBanner
              slotLabel={appointmentBootstrap.slotLabel}
              patientName={appointmentBootstrap.patientName}
            />
          )}

          {recoverableJobId && !isProcessing && !isProcessingAdditional && (
            <Card className="mb-6 w-full border-warning/40 bg-warning/10 dark:border-warning/50 dark:bg-warning/15">
              <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="font-medium text-warning-foreground">
                    Evolução por áudio em processamento ou pronta para recuperar
                  </p>
                  <p className="text-sm text-warning-foreground/90">
                    Se você saiu desta página ou o tempo de espera acabou, o servidor pode ainda estar
                    processando ou já ter terminado. Toque abaixo para verificar e carregar o resultado.
                  </p>
                </div>
                <Button
                  type="button"
                  className="shrink-0 gap-2 bg-warning text-warning-foreground hover:bg-warning/90"
                  onClick={() =>
                    void resumeEvolutionJob(
                      recoverableJobId,
                      recoverableJobSource,
                    )
                  }
                >
                  <RefreshCw className="h-4 w-4" aria-hidden />
                  Recuperar evolução
                </Button>
              </CardContent>
            </Card>
          )}

          {copyLastHydrating && (
            <Card className="mb-6 border-primary/30 bg-primary/5 shadow-sm">
              <CardContent className="flex items-center gap-3 py-4 text-sm text-primary">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                A carregar a última evolução como base de edição…
              </CardContent>
            </Card>
          )}

          {activePatientId && !existingPatientChip && (
            <CopyLastEvolutionPanel
              patientId={activePatientId}
              autoApply={copyLastFromUrlRef.current}
              hasExistingText={Boolean(transcription.trim())}
              className={copyLastHydrating ? "sr-only" : undefined}
              onSettled={() => setCopyLastHydrating(false)}
              onApply={(draft) => {
                applyContinuationDraft(draft, true);
                setCopyLastHydrating(false);
              }}
            />
          )}

          {/* Título Principal — oculto enquanto copyLast hidrata (evita «Nova Evolução» vazia) */}
          {!copyLastHydrating && (
          <h1 className="text-4xl font-bold text-foreground text-center mb-12">
            {appointmentBootstrap
              ? `Evolução · ${appointmentBootstrap.patientName}`
              : step === 'recording'
              ? 'Nova Evolução'
              : cameFromPatientPage.current
                ? `Evolução de ${patientData.nome || 'Paciente'}`
                : state === 'review'
                  ? 'Sua evolução transcrita pela IA'
                  : 'Nova Evolução'}
          </h1>
          )}

          {/* Área Centralizada - Botão de Gravação */}
          {step === 'recording' && !copyLastHydrating && (
          <div className="flex flex-col items-center justify-center min-h-[300px] space-y-8 mb-8">
            <EvolutionStateTransition stateKey={state} className="flex w-full flex-col items-center">
            {state === "initial" && (
              <div className="flex flex-col items-center space-y-8">
                <div className="flex w-full max-w-2xl flex-col items-center gap-3">
                  <div className="flex w-full flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                    <button
                      type="button"
                      onClick={() => {
                        const draft = continuationDraftRef.current;
                        if (draft) applyContinuationDraft(draft, true);
                        else setStep("form");
                      }}
                      className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-4 py-2 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:bg-white dark:text-primary dark:hover:bg-white/90"
                    >
                      Vou escrever primeiro
                    </button>
                    {!appointmentBootstrap ? (
                      <EvolveExistingPatientSearch
                        disabled={existingPatientBusy}
                        busy={existingPatientBusy}
                        onSelect={selectExistingPatient}
                      />
                    ) : null}
                  </div>
                  {existingPatientChip ? (
                    <div className="flex w-full items-start justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-left">
                      <p className="text-sm text-primary">
                        <span className="font-semibold">{existingPatientChip.name}.</span>{" "}
                        {existingPatientChip.detail}
                      </p>
                      <button
                        type="button"
                        onClick={clearExistingPatient}
                        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-primary hover:bg-primary/10"
                        aria-label="Limpar paciente selecionado"
                      >
                        <X className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  ) : null}
                </div>
                <RecordMicButton onClick={() => void startRecording()} />
                
                <div className="flex flex-col items-center space-y-4 w-full max-w-2xl">
                  <div className="flex flex-col items-center space-y-2">
                    <p className="text-foreground  text-3xl font-bold">Grave sua evolução com um áudio!</p>
                    <p className="text-foreground/90 dark:text-white text-lg">(você também pode upar exames abaixo 😉)</p>
                    <Link
                      href="/dashboard/recording-tips"
                      className="inline-flex items-center gap-2 text-sm text-primary hover:text-primary dark:text-primary dark:hover:text-primary/80 transition-colors mt-1"
                    >
                      <Lightbulb className="h-4 w-4" />
                      Dicas para a melhor gravação
                    </Link>
                  </div>

                  {/* Passo a passo áudio longo: só abaixo de xl (telemóvel); acima do card de instruções */}
                  <div
                    className="xl:hidden w-full space-y-3 rounded-xl border border-border bg-muted/95 p-3 shadow-sm  /70 dark:shadow-none"
                    aria-label="Passo a passo para gravações mais longas no telemóvel"
                  >
                    <p className="px-0.5 text-center text-[11px] leading-snug text-muted-foreground sm:text-xs">
                      A depender do tamanho do seu áudio, a transcrição da IA pode demorar até cerca de 2 minutos para carregar.
                    </p>
                    <p className="px-0.5 text-center text-xs font-bold leading-snug text-foreground  sm:text-sm">
                      {recordingAudioLimitBulletText(maxAudioMinutesForTips)}
                    </p>
                    <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                      {mobileRecordingTipSteps.map((step, idx) => (
                        <figure
                          key={`mobile-rec-tip-${idx}`}
                          className="flex min-w-0 flex-col gap-1 sm:gap-1.5"
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg border border-border bg-card  dark:bg-muted/90">
                            <Image
                              src={step.light}
                              alt={step.caption}
                              fill
                              className="object-contain object-top p-0.5 dark:hidden sm:p-1"
                              sizes="(max-width: 768px) 28vw, 200px"
                              unoptimized
                            />
                            <Image
                              src={step.dark}
                              alt={step.caption}
                              fill
                              className="hidden object-contain object-top p-0.5 dark:block sm:p-1"
                              sizes="(max-width: 768px) 28vw, 200px"
                              unoptimized
                            />
                          </div>
                          <figcaption className="text-center text-[10px] leading-tight text-muted-foreground sm:text-xs sm:leading-snug">
                            {step.caption}
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  </div>
                  
                  {/* Card com instruções */}
                  <Card className="bg-card/50 border-border w-full">
                    <CardContent className="pt-6 pb-6">
                      <div className="flex items-start gap-4">
                        <div className="flex-shrink-0">
                          <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center">
                            <Sparkles className="w-6 h-6 text-primary" />
                          </div>
                        </div>
                        <p className="text-muted-foreground text-xl leading-relaxed flex-1">
                          Você pode gravar sua evolução com o nome, idade, queixa, diagnóstico, HMA, parametros e condutos de forma mais simples e a IA irá tratar e organizar.
                          <br />
                          <span className="font-bold">Se for anexar o arquivo, faça-o antes de gravar!</span>
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Upload de Exames (Movido para etapa inicial) */}
                  <Card className="bg-card/50 border-border w-full mt-4">
                    <CardContent className="pt-6">
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <p className="inline-flex items-center gap-2 text-sm text-primary dark:text-primary">
                            <Lightbulb className="h-4 w-4" />
                            Dica: coloque os arquivos antes de gravar ou grave primeiro e os acrescente na página de edição
                          </p>
                          <Label htmlFor="examFile" className="text-foreground/90 text-xl font-semibold">
                            Anexar Exame ou Laudo (Opcional) - A IA irá cruzar os dados
                            {examFiles.length > 0 && (
                              <span className="text-muted-foreground ml-2">({examFiles.length}/3)</span>
                            )}
                          </Label>
                          
                          {/* Lista de arquivos anexados */}
                          {examFiles.length > 0 && (
                            <div className="space-y-2 mb-4">
                              {examFiles.map((file, index) => (
                                <div
                                  key={index}
                                  className="flex justify-between items-center bg-muted p-2 rounded border border-border"
                                >
                                  <p className="text-sm text-muted-foreground truncate flex-1 mr-4">
                                    <span className="font-medium text-foreground ">{file.name}</span>
                                  </p>
                                  <button
                                    onClick={() => handleRemoveExam(index)}
                                    className="text-destructive hover:text-destructive cursor-pointer transition-colors flex-shrink-0"
                                    type="button"
                                    aria-label={`Remover arquivo ${file.name}`}
                                  >
                                    <X size={20} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                          
                          <Input
                            id="examFile"
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png"
                            multiple
                            onChange={handleExamUpload}
                            disabled={examFiles.length >= 3}
                            className="bg-card border-border text-foreground file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-white hover:file:bg-primary/90 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          />
                          {examFiles.length >= 3 && (
                            <p className="text-xs text-muted-foreground mt-1">
                              Limite de 3 arquivos atingido. Remova um arquivo para adicionar outro.
                            </p>
                          )}
                        </div>
                        
                        {/* Botão para processar apenas com exames */}
                        {examFiles.length > 0 && (
                          <div className="mt-4 pt-4 border-t border-border">
                            <Button
                              onClick={processExamsOnly}
                              disabled={isProcessing || historyImportMode}
                              className="w-full bg-primary hover:bg-primary/90 gap-2"
                            >
                              {isProcessing ? (
                                <>
                                  <Loader2 className="h-5 w-5 animate-spin" />
                                  Processando exames...
                                </>
                              ) : (
                                <>
                                  <FileText className="h-5 w-5" />
                                  Evoluir apenas com exame ({examFiles.length} {examFiles.length === 1 ? 'arquivo' : 'arquivos'})
                                </>
                              )}
                            </Button>
                            <p className="text-xs text-muted-foreground mt-2 text-center">
                              A IA irá gerar uma evolução baseada apenas nos exames anexados
                            </p>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  <PatientHistoryImportPanel
                    enabled={historyImportMode}
                    onEnabledChange={setHistoryImportMode}
                    onPlanLimitHit={(kind) => setUpgradeLimitKind(kind)}
                  />
                </div>
                
              </div>
            )}

            {state === "recording" && (
              <div className="flex flex-col items-center space-y-6 w-full">
                <StopRecordingHint
                  variant="evolution"
                  elapsedSeconds={recordingSeconds}
                  maxSeconds={maxAudioSeconds}
                  paused={mainRecordingPaused}
                />
                <div
                  className={`flex flex-col items-center ${mainRecordingPaused ? "" : "animate-pulse"}`}
                >
                  <Button
                    onClick={() => void stopRecording()}
                    size="lg"
                    className="w-32 h-32 rounded-full bg-destructive hover:bg-destructive/90 shadow-2xl transition-all"
                  >
                    <Square className="w-20 h-20" />
                  </Button>
                  <div className="flex flex-col items-center gap-2 mt-4">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-3 h-3 rounded-full ${mainRecordingPaused ? "bg-success" : "bg-destructive animate-pulse"}`}
                      />
                      <p
                        className={`font-medium ${mainRecordingPaused ? "text-success" : "text-destructive"}`}
                      >
                        {mainRecordingPaused ? "Gravação em pausa" : "Gravando..."}
                      </p>
                    </div>
                    <RecordingDurationMarker
                      elapsedSeconds={recordingSeconds}
                      maxSeconds={maxAudioSeconds}
                    />
                    <div className="touch-controls-comfortable mt-1 flex flex-wrap items-center justify-center gap-2">
                      {isMediaRecorderPauseSupported(mediaRecorder) && mainRecordingPaused ? (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={resumeMainRecording}
                            className="gap-1.5 border border-border bg-card text-foreground shadow-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&_svg]:text-foreground"
                          >
                            <Play className="h-4 w-4 shrink-0 text-foreground" />
                            Continuar gravação
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => void discardMainRecording()}
                            className="gap-1.5 border border-border bg-card text-foreground shadow-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            Descartar o que foi gravado
                          </Button>
                        </>
                      ) : isMediaRecorderPauseSupported(mediaRecorder) ? (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={pauseMainRecording}
                            className="gap-1.5 border border-border bg-card text-foreground shadow-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&_svg]:text-foreground"
                          >
                            <Pause className="h-4 w-4 shrink-0 text-foreground" />
                            Pausar gravação
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => void discardMainRecording()}
                            className="gap-1.5 border border-border bg-card text-foreground shadow-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            Interromper gravação
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => void discardMainRecording()}
                          className="gap-1.5 border border-border bg-card text-foreground shadow-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          Interromper gravação
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
                
                {/* Transcrição Bruta em Tempo Real */}
                {rawTranscription && (
                  <Card className="bg-card border-border w-full max-w-2xl mt-4">
                    <CardContent className="pt-6">
                      <p className="text-xs text-muted-foreground mb-2">Transcrição em tempo real:</p>
                      <div className="bg-background border border-border rounded-lg p-4 min-h-[120px] max-h-[200px] overflow-y-auto">
                        <p className="text-foreground/90 text-sm whitespace-pre-wrap">{rawTranscription}</p>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {state === "processing" && isProcessing && (
              <div className="flex flex-col items-center space-y-6 w-full">
                {reducedMotion ? (
                  <Loader2 className="h-16 w-16 animate-spin text-clinical" />
                ) : (
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    className="flex h-16 w-16 items-center justify-center"
                  >
                    <Loader2 className="h-16 w-16 text-clinical" />
                  </motion.div>
                )}
                <div className="text-center space-y-2">
                  <p className="text-foreground/90 font-medium text-lg">
                    {isRecoveringJob
                      ? "Recuperando evolução pronta…"
                      : isExamsOnlyMode
                        ? "Analisando exames e gerando evolução..."
                        : "Processando, limpando e estruturando os dados..."}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {isExamsOnlyMode 
                      ? "A IA está lendo e extraindo informações dos arquivos anexados" 
                      : "A IA está analisando o áudio e organizando as informações"}
                  </p>
                </div>
                <div
                  className="w-full max-w-lg rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-left text-sm text-warning dark:border-warning/50 dark:bg-warning/15 dark:text-warning"
                  role="status"
                >
                  <p className="font-medium">Mantenha esta aba aberta</p>
                  <p className="mt-1 text-warning-foreground/90">
                    Consultas longas podem levar vários minutos. Evite fechar o navegador ou mudar de
                    app — se precisar sair, você poderá usar «Recuperar evolução» ao voltar a esta página.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={cancelProcessing}
                  className="min-touch-inline gap-1.5"
                >
                  <X className="h-4 w-4 shrink-0" aria-hidden />
                  Cancelar processamento
                </Button>
              </div>
            )}

            {state === "review" && (
              <div className="flex flex-col items-center space-y-4">
                <div className="flex items-center gap-2 text-success">
                  <div className="w-3 h-3 bg-success rounded-full" />
                  <p className="font-medium">Evolução processada com sucesso!</p>
                </div>
                <Button
                  onClick={() => {
                    setState("initial");
                    setTranscription("");
                    setExamsText("");
                    setRawTranscription("");
                    setIsProcessing(false);
                    setIsExamsOnlyMode(false);
                    finalTranscriptRef.current = "";
                    setPatientData({
                      nome: "",
                      idade: "",
                      dataNascimento: "",
                      ...emptyContactsForm(),
                      queixa: "",
                      diagnostico: "",
                      conduta: "",
                      dataAtendimento: isoToPtBrDate(todayIso),
                    });
                    setProfessionalData({
                      nome: "",
                      profissao: "",
                      conselho: "",
                      numeroConselho: "",
                      officeAddress: "",
                      phone: "",
                      email: "",
                    });
                    setLogo(null);
                    setExamFiles([]);
                    setHistoryImportMode(false);
                    // Limpar estados de vínculo de paciente similar
                    setSimilarPatientMatch(null);
                    setShowSimilarWarning(false);
                    setLinkedToExistingPatient(false);
                    linkedPatientIdRef.current = null;
                    clinicalContinuationRef.current = "";
                    continuationDraftRef.current = null;
                    setExistingPatientChip(null);
                    setActivePatientId(null);
                    setPendingPlanSessionCount(0);
                    setActivePlanServiceName(null);
                    dismissedSimilarNomeRef.current = null;
                    similarSearchQueryRef.current = null;
                    // Limpar input de arquivo
                    const fileInput = document.getElementById('examFile') as HTMLInputElement;
                    if (fileInput) {
                      fileInput.value = '';
                    }
                  }}
                  className="w-20 h-20 rounded-full bg-primary hover:bg-primary/90 shadow-lg transition-all"
                >
                  <RefreshCw className="w-10 h-10" />
                </Button>
              </div>
            )}
            </EvolutionStateTransition>
          </div>
          )}

          {/* Feedback de Sucesso na Etapa de Formulário */}
          {/* Só exibe o botão redondo de "Nova Evolução" quando a IA processou a evolução (state === "review") */}
          {step === 'form' && state === 'review' && !cameFromPatientPage.current && (
            <div className="flex flex-col items-center space-y-4 mb-8">
              <p className="text-success font-semibold text-center mb-4">
                Evolução processada com sucesso!
              </p>
              <Button
                onClick={() => {
                  setState("initial");
                  setStep('recording');
                  setTranscription("");
                  setRawTranscription("");
                  setIsProcessing(false);
                  setIsExamsOnlyMode(false);
                  finalTranscriptRef.current = "";
                  setPatientData({
                    nome: "",
                    idade: "",
                    dataNascimento: "",
                    ...emptyContactsForm(),
                    queixa: "",
                    diagnostico: "",
                    conduta: "",
                    dataAtendimento: isoToPtBrDate(todayIso),
                  });
                  setProfessionalData({
                    nome: "",
                    profissao: "",
                    conselho: "",
                    numeroConselho: "",
                    officeAddress: "",
                    phone: "",
                    email: "",
                  });
                  setLogo(null);
                  setExamFiles([]);
                  setHistoryImportMode(false);
                  // Limpar estados de vínculo de paciente similar
                  setSimilarPatientMatch(null);
                  setShowSimilarWarning(false);
                  setLinkedToExistingPatient(false);
                  linkedPatientIdRef.current = null;
                  clinicalContinuationRef.current = "";
                  continuationDraftRef.current = null;
                  setExistingPatientChip(null);
                  setActivePatientId(null);
                  setPendingPlanSessionCount(0);
                  setActivePlanServiceName(null);
                  dismissedSimilarNomeRef.current = null;
                  similarSearchQueryRef.current = null;
                  // Limpar input de arquivo
                  const fileInput = document.getElementById('examFile') as HTMLInputElement;
                  if (fileInput) {
                    fileInput.value = '';
                  }
                }}
                className="w-20 h-20 bg-primary hover:bg-primary/90 rounded-full flex items-center justify-center mx-auto mb-8 transition-all"
              >
                <RefreshCw size={40} className="text-foreground dark:text-white" />
              </Button>
            </div>
          )}

          {/* Botões de Acréscimo - ACIMA dos Dados do Paciente (quando vem de paciente existente) */}
          {step === 'form' && cameFromPatientPage.current && !copyLastHydrating && (
            <EvolutionEnrichmentTools
              isAddingAudio={isAddingAudio}
              startAdditionalRecording={startAdditionalRecording}
              stopAdditionalRecording={stopAdditionalRecording}
              discardAdditionalRecording={discardAdditionalRecording}
              additionalRecordingPaused={additionalRecordingPaused}
              pauseAdditionalRecording={pauseAdditionalRecording}
              resumeAdditionalRecording={resumeAdditionalRecording}
              isProcessingAdditional={isProcessingAdditional}
              isRevisingWithAI={isRevisingWithAI}
              additionalExamFiles={additionalExamFiles}
              handleAdditionalExamUpload={handleAdditionalExamUpload}
              handleRemoveAdditionalExam={handleRemoveAdditionalExam}
              processAdditionalExams={processAdditionalExams}
              reviseWithAI={reviseWithAI}
              additionalRawTranscription={additionalRawTranscription}
              fileInputResetKey={attachFileInputKey}
              recordingElapsedSeconds={
                isAddingAudio ? recordingSeconds : undefined
              }
              recordingMaxSeconds={
                isAddingAudio ? maxAudioSeconds : undefined
              }
              showAudioButton
            />
          )}

          {/* Campos Estruturados - ACIMA da Transcrição */}
          {(state === "review" || step === 'form') && !copyLastHydrating && (
                  <Card className="bg-card border-border mb-6">
              <CardHeader>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <CardTitle className="text-foreground">Dados do Paciente</CardTitle>
                  <div className="space-y-1 w-full sm:w-auto sm:min-w-[240px]">
                    <Label className="text-foreground/90 text-xs">Data do atendimento</Label>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full justify-start gap-2 bg-card text-foreground border-border hover:bg-muted"
                      onClick={() => {
                        const input = attendanceDateInputRef.current;
                        if (!input) return;
                        const picker = input as HTMLInputElement & { showPicker?: () => void };
                        if (typeof picker.showPicker === "function") picker.showPicker();
                        else input.click();
                      }}
                    >
                      <CalendarDays className="h-4 w-4" />
                      {patientData.dataAtendimento}
                    </Button>
                    <input
                      ref={attendanceDateInputRef}
                      type="date"
                      value={ptBrToIsoDate(patientData.dataAtendimento) || todayIso}
                      onChange={(e) =>
                        setPatientData((prev) => ({
                          ...prev,
                          dataAtendimento: isoToPtBrDate(e.target.value),
                        }))
                      }
                      className="sr-only"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2 relative">
                    <Label htmlFor="nome" className="text-foreground/90">Nome</Label>
                    <Input
                      id="nome"
                      value={patientData.nome}
                      onChange={(e) => {
                        const next = e.target.value;
                        setPatientData({...patientData, nome: next});
                        // Limpar aviso se o usuário editar o nome
                        if (showSimilarWarning) {
                          setShowSimilarWarning(false);
                          setSimilarPatientMatch(null);
                          similarSearchQueryRef.current = null;
                        }
                        dismissedSimilarNomeRef.current = null;
                      }}
                      onBlur={(e) => {
                        // Ao sair do campo nome, verificar similares (apenas novos pacientes)
                        if (!cameFromPatientPage.current && e.target.value.trim().length >= 2) {
                          void checkSimilarPatients(e.target.value.trim());
                        }
                      }}
                      className={`bg-card border-border text-foreground ${
                        linkedToExistingPatient ? 'border-success dark:border-success ring-1 ring-success' : ''
                      }`}
                      readOnly={linkedToExistingPatient}
                    />
                    {linkedToExistingPatient && (
                      <p className="text-xs text-success mt-1">
                        {appointmentBootstrap
                          ? appointmentBootstrap.requiresPatientLinkChoice
                            ? "Vinculado ao paciente escolhido para esta marcação"
                            : "Vinculado à marcação da agenda"
                          : "Vinculado ao paciente existente"}
                      </p>
                    )}

                    {/* Aviso de nome similar — no fluxo do formulário (visível, sem sobrepor campos) */}
                    {showSimilarWarning && similarPatientMatch && !cameFromPatientPage.current && (
                      <div
                        role="dialog"
                        aria-live="polite"
                        className="relative z-20 mt-2"
                      >
                        <div
                          aria-hidden
                          className="absolute -top-2 left-8 h-0 w-0 border-x-8 border-b-8 border-x-transparent border-b-border"
                        />
                        <div
                          aria-hidden
                          className="absolute -top-[7px] left-[34px] h-0 w-0 border-x-[7px] border-b-[7px] border-x-transparent border-b-popover"
                        />
                        <div className="relative isolate rounded-lg border border-border bg-popover p-4 text-popover-foreground shadow-xl ring-1 ring-black/10 dark:ring-white/10">
                          <p className="text-sm leading-relaxed text-foreground">
                            {appointmentBootstrap?.requiresPatientLinkChoice && (
                              <>
                                O nome desta marcação (
                                <strong className="text-primary">
                                  &quot;{appointmentBootstrap.patientName}&quot;
                                </strong>
                                ) difere do paciente vinculado (
                                <strong className="text-primary">
                                  &quot;{appointmentBootstrap.registeredPatientName}&quot;
                                </strong>
                                ).{" "}
                              </>
                            )}
                            Identifiquei que você tem um paciente já cadastrado com o nome de{' '}
                            <strong className="text-primary">&quot;{similarPatientMatch.name}&quot;</strong>.
                            {similarPatientMatch.diagnosis && (
                              <span className="text-muted-foreground"> ({similarPatientMatch.diagnosis})</span>
                            )}
                            {' '}Deseja vincular essa evolução a esse paciente?
                          </p>
                          <div className="mt-3 flex flex-wrap items-center gap-3">
                            <Button
                              type="button"
                              onClick={() => {
                                // Vincular ao paciente existente
                                linkedPatientIdRef.current = similarPatientMatch.id;
                                setActivePatientId(similarPatientMatch.id);
                                setLinkedToExistingPatient(true);
                                setShowSimilarWarning(false);
                                dismissedSimilarNomeRef.current = null;
                                similarSearchQueryRef.current = null;
                                setPatientData(prev => ({
                                  ...prev,
                                  nome: similarPatientMatch.name,
                                  idade: similarPatientMatch.age || prev.idade,
                                  diagnostico: similarPatientMatch.diagnosis || prev.diagnostico,
                                }));
                                void getPatientNewEvolutionPrefill(similarPatientMatch.id).then(
                                  (prefill) => {
                                    if (prefill.success && prefill.data) {
                                      setPendingPlanSessionCount(
                                        prefill.data.pendingPlanSessionCount ?? 0,
                                      );
                                      setActivePlanServiceName(
                                        prefill.data.activePlanServiceName ?? null,
                                      );
                                    }
                                  },
                                );
                                toast.success(`Evolução vinculada ao paciente "${similarPatientMatch.name}"`);
                              }}
                              size="sm"
                              className="bg-primary hover:bg-primary/90 px-6"
                            >
                              SIM
                            </Button>
                            <Button
                              type="button"
                              onClick={() => {
                                // Só silencia a query que o utilizador digitou/pesquisou —
                                // nunca o nome do paciente já cadastrado (evita esconder o
                                // aviso se depois escreverem o mesmo nome para vincular).
                                const query =
                                  similarSearchQueryRef.current?.trim() ||
                                  patientData.nome.trim();
                                dismissedSimilarNomeRef.current =
                                  query.length >= 2 ? query : null;
                                similarSearchQueryRef.current = null;
                                setShowSimilarWarning(false);
                                setSimilarPatientMatch(null);
                              }}
                              size="sm"
                              className="bg-destructive hover:bg-destructive/90 px-6"
                            >
                              NÃO
                            </Button>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                            Caso não seja o mesmo paciente, diferencie o nome com o sobrenome do novo paciente. Após vincular com o já existente só poderá mudar apagando a evolução.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dataNascimento" className="text-foreground/90">
                      Data de nascimento
                    </Label>
                    <Input
                      id="dataNascimento"
                      type="date"
                      value={patientData.dataNascimento}
                      onChange={(e) =>
                        setPatientData({
                          ...patientData,
                          dataNascimento: e.target.value,
                        })
                      }
                      className="bg-card border-border text-foreground"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="idade" className="text-foreground/90">Idade</Label>
                    <Input
                      id="idade"
                      value={patientData.idade}
                      onChange={(e) => setPatientData({...patientData, idade: e.target.value})}
                      readOnly={Boolean(patientData.dataNascimento)}
                      placeholder={
                        patientData.dataNascimento
                          ? "Calculada pela data de nascimento e do atendimento"
                          : undefined
                      }
                      className="bg-card border-border text-foreground"
                    />
                  </div>
                </div>
                <PatientOptionalContactsFields
                  idPrefix="evolucao-paciente"
                  values={patientData}
                  onChange={(patch) =>
                    setPatientData((prev) => ({ ...prev, ...patch }))
                  }
                />
                <div className="space-y-2">
                  <Label htmlFor="queixa" className="text-foreground/90">Queixa Principal</Label>
                  <Input
                    id="queixa"
                    value={patientData.queixa}
                    onChange={(e) => setPatientData({...patientData, queixa: e.target.value})}
                    className="bg-card border-border text-foreground"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="diagnostico" className="text-foreground/90">Diagnóstico</Label>
                  <Input
                    id="diagnostico"
                    value={patientData.diagnostico}
                    onChange={(e) => setPatientData({...patientData, diagnostico: e.target.value})}
                    className="bg-card border-border text-foreground"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="conduta" className="text-foreground/90">Conduta</Label>
                  <Input
                    id="conduta"
                    value={patientData.conduta}
                    onChange={(e) => setPatientData({...patientData, conduta: e.target.value})}
                    className="bg-card border-border text-foreground"
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Botões de Acréscimo na Página de Edição (Fluxo Tradicional - novos pacientes) */}
          {step === 'form' && !cameFromPatientPage.current && (
            <EvolutionEnrichmentTools
              isAddingAudio={isAddingAudio}
              startAdditionalRecording={startAdditionalRecording}
              stopAdditionalRecording={stopAdditionalRecording}
              discardAdditionalRecording={discardAdditionalRecording}
              additionalRecordingPaused={additionalRecordingPaused}
              pauseAdditionalRecording={pauseAdditionalRecording}
              resumeAdditionalRecording={resumeAdditionalRecording}
              isProcessingAdditional={isProcessingAdditional}
              isRevisingWithAI={isRevisingWithAI}
              additionalExamFiles={additionalExamFiles}
              handleAdditionalExamUpload={handleAdditionalExamUpload}
              handleRemoveAdditionalExam={handleRemoveAdditionalExam}
              processAdditionalExams={processAdditionalExams}
              reviseWithAI={reviseWithAI}
              additionalRawTranscription={additionalRawTranscription}
              fileInputResetKey={attachFileInputKey}
              recordingElapsedSeconds={
                isAddingAudio ? recordingSeconds : undefined
              }
              recordingMaxSeconds={
                isAddingAudio ? maxAudioSeconds : undefined
              }
              showAudioButton={currentPlan !== "BASICO"}
            />
          )}

          {/* Área de Transcrição Técnica - ABAIXO dos campos */}
          {(state === "review" || step === 'form') && (
                  <Card className="bg-card border-border mb-6">
              <CardHeader>
                <CardTitle className="text-foreground">Transcrição Técnica (IA)</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  className="h-64 resize-none bg-card border-border text-foreground placeholder:text-muted-foreground"
                  value={transcription}
                  onChange={(e) => setTranscription(e.target.value)}
                  placeholder="A transcrição corrigida aparecerá aqui..."
                />
              </CardContent>
            </Card>
          )}

          {(state === "review" || step === "form") &&
            pendingPlanSessionCount > 0 &&
            linkedToExistingPatient && (
            <Card className="mb-6 border-clinical/30 bg-clinical/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Plano ativo — baixa automática</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Este paciente tem{" "}
                  <strong className="text-foreground">
                    {pendingPlanSessionCount} sessão(ões) pendente(s)
                  </strong>
                  {activePlanServiceName ? (
                    <>
                      {" "}
                      em «
                      <strong className="text-foreground">{activePlanServiceName}</strong>»
                    </>
                  ) : null}
                  . Ao salvar a evolução, a próxima sessão será marcada como realizada na data do
                  atendimento (aba Serviços/Fiscal).
                </p>
              </CardContent>
            </Card>
          )}

          {(state === "review" || step === "form") && financialServiceSuggestion && (
            <Card
              className={
                financialServiceSuggestion.catalogMissing
                  ? "mb-6 border-warning/40 bg-warning/10"
                  : "mb-6 border-clinical/30 bg-clinical/5"
              }
            >
              <CardHeader>
                <CardTitle className="text-base">
                  {financialServiceSuggestion.catalogMissing
                    ? "Plano mencionado — catálogo incompleto"
                    : financialServiceSuggestion.purchaseType === "PACKAGE"
                      ? "Plano/pacote identificado no áudio"
                      : "Possível serviço identificado"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {financialServiceSuggestion.catalogMissing ? (
                  <p className="text-sm text-muted-foreground">
                    O áudio indica que o paciente{" "}
                    <strong className="text-foreground">contratou um plano</strong>
                    {financialServiceSuggestion.sessionCount >= 2
                      ? ` de ${financialServiceSuggestion.sessionCount} sessões`
                      : ""}
                    {financialServiceSuggestion.commercialCarePlan?.serviceNameHint ||
                    (financialServiceSuggestion.catalogMissing &&
                      financialServiceSuggestion.serviceName &&
                      !financialServiceSuggestion.serviceName.startsWith("Serviço do plano"))
                      ? ` («${
                          financialServiceSuggestion.commercialCarePlan?.serviceNameHint ||
                          financialServiceSuggestion.serviceName
                        }»)`
                      : ""}
                    , mas não há serviço correspondente no catálogo ativo. Cadastre o serviço em{" "}
                    <Link
                      href="/dashboard/finances"
                      className="font-medium text-foreground underline underline-offset-2"
                    >
                      Consultório Financeiro
                    </Link>{" "}
                    e depois vincule em Serviços/Fiscal na ficha do paciente. Um lembrete
                    flutuante ficará disponível nessa aba.
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    A transcrição indica{" "}
                    <strong className="text-foreground">
                      {financialServiceSuggestion.serviceName}
                    </strong>
                    {financialServiceSuggestion.purchaseType === "PACKAGE"
                      ? ` como plano/pacote de ${financialServiceSuggestion.sessionCount} sessões`
                      : " como serviço avulso"}
                    {financialServiceSuggestion.thisVisitIsPlanSession
                      ? " — esta consulta será contabilizada como 1ª sessão realizada na data do atendimento."
                      : "."}{" "}
                    Confirme abaixo para gravar no paciente (Serviços/Fiscal) e no Consultório
                    Financeiro quando houver pagamento.
                  </p>
                )}
                {financialServiceSuggestion.sessionsAlreadyDone != null &&
                  financialServiceSuggestion.sessionsAlreadyDone > 1 && (
                  <p className="text-xs text-muted-foreground">
                    O áudio menciona {financialServiceSuggestion.sessionsAlreadyDone} sessões já
                    realizadas. A data de hoje baixa a sessão desta evolução; para baixas
                    históricas com datas, use a aba Serviços/Fiscal na ficha do paciente.
                  </p>
                )}
                {!appointmentBootstrap && !financialServiceSuggestion.catalogMissing && (
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={acceptFinancialSuggestion}
                      onChange={(event) => setAcceptFinancialSuggestion(event.target.checked)}
                    />
                    {pendingPlanSessionCount > 0 &&
                    !financialServiceSuggestion.commercialCarePlan?.contracted
                      ? "Ignorar o plano já ativo e vincular um serviço/plano novo ao salvar"
                      : financialServiceSuggestion.thisVisitIsPlanSession
                        ? "Ao salvar a evolução, vincular este plano e marcar a 1ª sessão como realizada"
                        : "Ao salvar a evolução, vincular este serviço/plano ao paciente"}
                  </label>
                )}
                {acceptFinancialSuggestion &&
                  !appointmentBootstrap &&
                  !financialServiceSuggestion.catalogMissing && (
                  <>
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={registerEvolutionPayment}
                      onChange={(event) =>
                        setRegisterEvolutionPayment(event.target.checked)
                      }
                    />
                    Pagamento já recebido — registrar entrada no Consultório Financeiro
                  </label>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <Label htmlFor="evolution-finance-type">Modalidade</Label>
                      <select
                        id="evolution-finance-type"
                        className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:bg-card"
                        value={suggestedPurchaseType}
                        onChange={(event) =>
                          setSuggestedPurchaseType(
                            event.target.value as "SINGLE" | "PACKAGE",
                          )
                        }
                      >
                        <option value="SINGLE">Serviço avulso</option>
                        <option value="PACKAGE">Plano/pacote</option>
                      </select>
                    </div>
                    {suggestedPurchaseType === "PACKAGE" && (
                      <div>
                        <Label htmlFor="evolution-finance-sessions">Sessões</Label>
                        <Input
                          id="evolution-finance-sessions"
                          type="number"
                          min={2}
                          max={200}
                          value={suggestedSessionCount}
                          onChange={(event) => setSuggestedSessionCount(event.target.value)}
                        />
                      </div>
                    )}
                    <div>
                      <Label htmlFor="evolution-finance-price">Valor (R$)</Label>
                      <Input
                        id="evolution-finance-price"
                        inputMode="decimal"
                        value={suggestedPriceRaw}
                        onChange={(event) => setSuggestedPriceRaw(event.target.value)}
                      />
                    </div>
                    {registerEvolutionPayment && (
                      <div>
                        <Label htmlFor="evolution-finance-method">Forma de pagamento</Label>
                        <select
                          id="evolution-finance-method"
                          className="flex h-10 w-full rounded-md border border-border bg-white px-3 text-sm dark:bg-card"
                          value={suggestedPaymentMethod}
                          onChange={(event) =>
                            setSuggestedPaymentMethod(
                              event.target.value as CommercialPaymentMethod,
                            )
                          }
                        >
                          {(Object.keys(METHOD_PT) as FinancialTransactionMethod[]).map(
                            (method) => (
                              <option key={method} value={method}>
                                {METHOD_PT[method]}
                              </option>
                            ),
                          )}
                        </select>
                      </div>
                    )}
                  </div>
                  </>
                )}
                {appointmentBootstrap && (
                  <p className="text-xs text-muted-foreground">
                    Esta evolução veio da Agenda. O serviço, a receita e a baixa de sessão
                    serão tratados pela marcação vinculada para evitar duplicidade.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {(state === "review" || step === "form") && (
            <EvolutionArtifactsReviewEditor
              professionalActions={reviewProfessionalActions}
              patientHandout={reviewPatientHandout}
              medicationsAndSupplements={reviewMedicationsAndSupplements}
              onProfessionalActionsChange={(next) => {
                setReviewProfessionalActions(next);
                evolutionExtrasRef.current = {
                  ...evolutionExtrasRef.current,
                  professionalActions: next,
                };
              }}
              onPatientHandoutChange={(next) => {
                setReviewPatientHandout(next);
                evolutionExtrasRef.current = {
                  ...evolutionExtrasRef.current,
                  patientHandout: next,
                };
              }}
              onMedicationsAndSupplementsChange={(next) => {
                setReviewMedicationsAndSupplements(next);
                evolutionExtrasRef.current = {
                  ...evolutionExtrasRef.current,
                  medicationsAndSupplements: next,
                };
              }}
            />
          )}

          {(state === "review" || step === "form") && requiresClinicalReview && (
            <Card className="mb-6 border-amber-500/60 bg-amber-500/5">
              <CardHeader>
                <CardTitle className="text-foreground">
                  Revisão clínica necessária
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  A IA citou termos clínicos (diagnóstico ou conduta) que não
                  aparecem no relato do paciente. Confira esses campos antes de
                  salvar a evolução.
                </p>
                <label className="flex items-start gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={clinicalReviewAcknowledged}
                    onChange={(e) => setClinicalReviewAcknowledged(e.target.checked)}
                  />
                  <span>
                    Revisei diagnóstico e conduta e confirmo que os termos
                    clínicos podem ser salvos.
                  </span>
                </label>
              </CardContent>
            </Card>
          )}

          {/* Área de Exames Complementares - Separada da transcrição técnica */}
          {(state === "review" || step === 'form') && examsText && (
                  <Card className="bg-card border-border mb-6">
              <CardHeader>
                <CardTitle className="text-foreground">Exames Complementares</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  className="h-64 resize-none bg-card border-border text-foreground placeholder:text-muted-foreground"
                  value={examsText}
                  onChange={(e) => setExamsText(e.target.value)}
                  placeholder="A análise dos exames complementares aparecerá aqui..."
                />
              </CardContent>
            </Card>
          )}

          {/* Formulário de Dados Profissionais */}
          {(state === "review" || step === 'form') && (
                  <Card className="bg-card border-border mb-6">
              <CardHeader>
                <CardTitle className="text-foreground">Dados Profissionais</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="professionalName" className="text-foreground/90">
                      Nome do Profissional
                    </Label>
                    <Input
                      id="professionalName"
                      type="text"
                      value={professionalData.nome}
                      onChange={(e) =>
                        setProfessionalData({ ...professionalData, nome: e.target.value })
                      }
                      className="bg-card border-border text-foreground"
                      placeholder="Seu nome completo"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="profession" className="text-foreground/90">
                      Profissão
                    </Label>
                    <Input
                      id="profession"
                      type="text"
                      value={professionalData.profissao}
                      readOnly
                      className="bg-muted border-border text-muted-foreground cursor-not-allowed"
                      placeholder="Definida no cadastro"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="council" className="text-foreground/90">
                      Conselho
                    </Label>
                    <Input
                      id="council"
                      type="text"
                      value={professionalData.conselho}
                      readOnly
                      className="bg-muted border-border text-muted-foreground cursor-not-allowed"
                      placeholder="Preenchido automaticamente"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="councilNumber" className="text-foreground/90">
                      Número do Conselho
                    </Label>
                    <Input
                      id="councilNumber"
                      type="text"
                      value={professionalData.numeroConselho}
                      onChange={(e) =>
                        setProfessionalData({
                          ...professionalData,
                          numeroConselho: e.target.value,
                        })
                      }
                      className="bg-card border-border text-foreground"
                      placeholder={councilNumberLabel}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="officeAddress" className="text-foreground/90">
                    Local de Atendimento
                  </Label>
                  <Input
                    id="officeAddress"
                    type="text"
                    value={professionalData.officeAddress}
                    onChange={(e) =>
                      setProfessionalData({
                        ...professionalData,
                        officeAddress: e.target.value,
                      })
                    }
                    className="bg-card border-border text-foreground"
                    placeholder="Ex: Rua Exemplo, 123 - São Paulo/SP"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone" className="text-foreground/90">
                    Telefone/WhatsApp
                  </Label>
                  <Input
                    id="phone"
                    type="text"
                    value={professionalData.phone}
                    onChange={(e) =>
                      setProfessionalData({
                        ...professionalData,
                        phone: e.target.value,
                      })
                    }
                    className="bg-card border-border text-foreground"
                    placeholder="Ex: (11) 98765-4321"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-foreground/90">
                    E-mail para envio
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    value={professionalData.email}
                    onChange={(e) =>
                      setProfessionalData({ ...professionalData, email: e.target.value })
                    }
                    className="bg-card border-border text-foreground"
                    placeholder="seu@email.com"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="logo" className="text-foreground/90">
                    Logo do Profissional (Opcional)
                  </Label>
                  {logo && (
                    <div className="mb-2">
                      <img
                        src={logo}
                        alt="Preview da logo"
                        className="w-20 h-20 object-contain rounded border border-border bg-muted p-2"
                      />
                    </div>
                  )}
                  <Input
                    id="logo"
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="bg-card border-border text-foreground file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-white hover:file:bg-primary/90 cursor-pointer"
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Botão Gerar Evolução */}
          {(state === "review" || step === 'form') && (
            <div className="flex justify-end">
              <Button
                onClick={handleGeneratePDF}
                size="lg"
                disabled={isUploading}
                className="bg-success hover:bg-success/90 gap-2 disabled:opacity-50"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Gerando evolução...
                  </>
                ) : (
                  <>
                    <FileText className="h-5 w-5" />
                    Gerar Evolução
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Overlay de sucesso: "Evolução feita! Agora você deseja:" */}
      {showEvolutionSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 dark:bg-black/70">
          <div className="bg-card border border-border rounded-xl shadow-xl max-w-md w-full p-6 space-y-5">
            <div className="flex justify-end -mt-1 -mr-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setShowEvolutionSuccessModal(false)}
                className="h-8 w-8 text-muted-foreground hover:text-foreground dark:text-muted-foreground dark:hover:text-white"
                aria-label="Fechar opções de navegação"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-center text-lg font-semibold text-foreground ">
              Evolução feita! Agora você deseja:
            </p>
            {lastSessionConsumption?.consumed ? (
              <p className="text-center text-sm text-muted-foreground">
                {formatEvolutionSessionConsumptionMessage(lastSessionConsumption)}
                {formatEvolutionFinanceFollowUp(lastSessionConsumption)
                  ? ` ${formatEvolutionFinanceFollowUp(lastSessionConsumption)}`
                  : ""}
              </p>
            ) : null}
            <div className="flex flex-col gap-3">
              {savedPatientIdForNav && lastSessionConsumption?.consumed ? (
                <Button
                  type="button"
                  onClick={() => {
                    setShowEvolutionSuccessModal(false);
                    const sessionQ = lastSessionConsumption.sessionId
                      ? `&session=${encodeURIComponent(lastSessionConsumption.sessionId)}`
                      : "";
                    router.push(
                      `/dashboard/patients/${savedPatientIdForNav}?tab=services${sessionQ}`,
                    );
                  }}
                  className="w-full bg-clinical hover:bg-clinical/90 gap-2"
                  size="lg"
                >
                  Ver Serviços / Fiscal
                </Button>
              ) : null}
              {savedPatientIdForNav &&
              lastSessionConsumption?.consumed &&
              lastSessionConsumption.hasIncomePayment === false &&
              lastSessionConsumption.purchaseId ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowEvolutionSuccessModal(false);
                    router.push(
                      buildFinanceDeepLink({
                        tab: "analisar",
                        action: "collect",
                        patientId: savedPatientIdForNav,
                        purchaseId: lastSessionConsumption.purchaseId,
                      }),
                    );
                  }}
                  className="w-full gap-2"
                  size="lg"
                >
                  Registrar entrada no caixa
                </Button>
              ) : null}
              <Button
                type="button"
                onClick={() => {
                  setShowEvolutionSuccessModal(false);
                  // Mesmo path: forçar navegação completa para reiniciar o fluxo.
                  window.location.assign("/dashboard/new-evolution");
                }}
                className="w-full bg-primary hover:bg-primary/90 gap-2"
                size="lg"
              >
                <FileText className="h-4 w-4" />
                Fazer outra evolução
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setShowEvolutionSuccessModal(false);
                  router.push("/dashboard/patients");
                }}
                className="w-full bg-clinical hover:bg-clinical/90  gap-2"
                size="lg"
              >
                <Users className="h-4 w-4" />
                Ir para Pacientes
              </Button>
              {appointmentBootstrap && (
                <Button
                  type="button"
                  onClick={() => {
                    setShowEvolutionSuccessModal(false);
                    router.push("/dashboard/agenda");
                  }}
                  className="w-full bg-primary hover:bg-primary/90 gap-2"
                  size="lg"
                >
                  <CalendarDays className="h-4 w-4" />
                  Voltar à agenda
                </Button>
              )}
              <Button
                type="button"
                onClick={() => {
                  setShowEvolutionSuccessModal(false);
                  router.push("/dashboard");
                }}
                className="w-full bg-clinical hover:bg-clinical/90  gap-2"
                size="lg"
              >
                <LayoutDashboard className="h-4 w-4" />
                {DASHBOARD_HOME_LINK_LABELS.irPara}
              </Button>
            </div>
          </div>
        </div>
      )}

      <PlanLimitUpgradeModal
        open={upgradeLimitKind !== null}
        onClose={() => {
          setUpgradeLimitKind(null);
          setUpgradeLimitPdfGenerated(false);
        }}
        kind={upgradeLimitKind}
        currentPlan={currentPlan}
        audioSeconds={maxAudioSecondsRef.current}
        pdfGenerated={upgradeLimitPdfGenerated}
      />
    </div>
  );
}
