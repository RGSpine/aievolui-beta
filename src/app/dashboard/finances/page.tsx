"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Mic, Square, Upload, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { listAppointmentPatients } from "@/app/actions/appointment";
import {
  consumeServiceSessionManual,
  createFinancialTransaction,
  createPatientPurchase,
  listFinancialTransactions,
  listPatientPurchases,
  listProfessionalServices,
  summarizeFinancialPeriod,
  upsertProfessionalService,
} from "@/app/actions/clinic-finances";
import { cn } from "@/lib/utils";
import { getSupportedRecorderMimeOptions, fileExtensionForAudioBlob } from "@/lib/audio-recording-mime";
import { RecordingDurationMarker } from "@/components/dashboard/RecordingDurationMarker";
import { getMyPlanLimits } from "@/app/actions/billing";
import type { OfficeFinanceExtractionEnvelope } from "@/lib/office-finance-ai-extract";
import { pollOfficeFinanceExtractionUntilDone } from "@/lib/office-finance-async-client";
import type { FinancialTransactionKind, FinancialTransactionMethod } from "@prisma/client";
import { FinanceAgentBox } from "@/components/dashboard/finances/FinanceAgentBox";
import { FinancePeriodReport } from "@/components/dashboard/finances/FinancePeriodReport";
import { RecurringExpensesPanel } from "@/components/dashboard/finances/RecurringExpensesPanel";
import { ProFeatureGate } from "@/components/ProFeatureGate";

const MAX_FINANCE_AI_ATTACHMENTS = 5;

/** Corpo útil da resposta síncrona ou do `result` quando o job assíncrono termina */
type OfficeFinanceAiExtractPayload = Partial<{
  success: boolean;
  error?: string;
  envelope?: OfficeFinanceExtractionEnvelope;
}>;

function formatBrlFromCents(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    cents / 100,
  );
}

function rawMoneyToCents(raw: string): number | null {
  const trimmed = raw.replace(/\s/g, "").replace(/[^\d,.-]/g, "");
  if (!trimmed || trimmed === "-") return null;
  const normalized = trimmed.includes(",") ? trimmed.replace(/\./g, "").replace(",", ".") : trimmed;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

function toDateInput(v: Date): string {
  const y = v.getFullYear();
  const m = String(v.getMonth() + 1).padStart(2, "0");
  const d = String(v.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const METHOD_PT: Record<FinancialTransactionMethod, string> = {
  CASH: "Dinheiro",
  PIX: "PIX",
  CARD: "Cartão",
  TRANSFER: "Transferência",
  OTHER: "Outro",
};

const KIND_PT: Record<FinancialTransactionKind, string> = {
  INCOME: "Receita",
  EXPENSE: "Despesa",
};

type PatientPurchasesPayload = Exclude<
  Extract<Awaited<ReturnType<typeof listPatientPurchases>>, { success: true }>["data"],
  undefined
>;

/** Botões claros sobre fundo herdado na agenda — mesmo padrão legível em dark */
const outlineFinanceBtn =
  "dark:border-slate-300 dark:bg-white dark:text-black dark:hover:bg-slate-100 dark:[&_svg]:text-black";

export default function FinancesPage() {
  const [loadingPatients, setLoadingPatients] = useState(true);
  const [busy, setBusy] = useState(false);
  const [patients, setPatients] = useState<Array<{ id: string; name: string }>>([]);
  const [services, setServices] = useState<
    Array<{
      id: string;
      name: string;
      description: string | null;
      defaultPriceCents: number;
      active: boolean;
    }>
  >([]);

  const [periodStartStr, setPeriodStartStr] = useState(() => {
    const d = new Date();
    return toDateInput(new Date(d.getFullYear(), d.getMonth(), 1));
  });
  const [periodEndStr, setPeriodEndStr] = useState(() => toDateInput(new Date()));
  const [summary, setSummary] = useState<{
    incomeCents: number;
    expenseCents: number;
    netCents: number;
  } | null>(null);
  const [txRows, setTxRows] = useState<
    Array<{
      id: string;
      kind: FinancialTransactionKind;
      amountCents: number;
      occurredAt: Date;
      method: FinancialTransactionMethod;
      description: string | null;
      patientId: string | null;
    }>
  >([]);

  const [purchasePatientId, setPurchasePatientId] = useState("");
  const [purchaseServiceId, setPurchaseServiceId] = useState("");
  const [purchaseType, setPurchaseType] = useState<"SINGLE" | "PACKAGE">("SINGLE");
  const [purchasePackageSessions, setPurchasePackageSessions] = useState("10");
  const [purchasePriceRaw, setPurchasePriceRaw] = useState("");
  const [purchaseNotes, setPurchaseNotes] = useState("");
  const [registerPayment, setRegisterPayment] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<FinancialTransactionMethod>("PIX");

  const [txKind, setTxKind] = useState<FinancialTransactionKind>("INCOME");
  const [txAmountRaw, setTxAmountRaw] = useState("");
  const [txDateStr, setTxDateStr] = useState(() => toDateInput(new Date()));
  const [txMethod, setTxMethod] = useState<FinancialTransactionMethod>("PIX");
  const [txDescription, setTxDescription] = useState("");
  const [txPatientId, setTxPatientId] = useState("");

  const [svcName, setSvcName] = useState("");
  const [svcDesc, setSvcDesc] = useState("");
  const [svcPriceRaw, setSvcPriceRaw] = useState("");
  const [editingSvcId, setEditingSvcId] = useState<string | null>(null);

  const [financePlan, setFinancePlan] = useState<{
    maxAudioMinutes: number;
    officeFinanceAllowsImageUpload: boolean;
    canUseFinanceAssistant: boolean;
  } | null>(null);
  const [aiImageFiles, setAiImageFiles] = useState<File[]>([]);
  const [financeImageInputKey, setFinanceImageInputKey] = useState(0);
  const [financeRecording, setFinanceRecording] = useState(false);
  const [financeElapsedSec, setFinanceElapsedSec] = useState(0);
  const [financeRecordedBlob, setFinanceRecordedBlob] = useState<Blob | null>(null);
  const [extractingAi, setExtractingAi] = useState(false);

  const financeRecorderRef = useRef<MediaRecorder | null>(null);
  const financeChunksRef = useRef<BlobPart[]>([]);
  const financeStreamRef = useRef<MediaStream | null>(null);
  const financeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const financeTickRef = useRef(0);
  const discardFinanceRecordingRef = useRef(false);
  const financeSecAtStopRef = useRef(0);

  const [purchaseHistory, setPurchaseHistory] = useState<PatientPurchasesPayload | null>(null);
  const [reportReloadKey, setReportReloadKey] = useState(0);

  const loadCatalog = useCallback(async () => {
    const res = await listProfessionalServices();
    if (!res.success || !res.data) {
      toast.error(res.success ? "Catálogo vazio." : res.error);
      return;
    }
    setServices(res.data);
  }, []);

  const loadPatients = useCallback(async () => {
    setLoadingPatients(true);
    try {
      const res = await listAppointmentPatients();
      if (!res.success) {
        toast.error(res.error ?? "Pacientes não carregados");
        setPatients([]);
        return;
      }
      setPatients(res.data ?? []);
    } finally {
      setLoadingPatients(false);
    }
  }, []);

  const loadPatientPurchasesPanel = useCallback(async (pid: string) => {
    if (!pid) {
      setPurchaseHistory(null);
      return;
    }
    const res = await listPatientPurchases(pid);
    if (!res.success || !res.data) {
      if (!res.success) toast.error(res.error);
      return;
    }
    setPurchaseHistory(res.data);
  }, []);

  const loadPeriod = useCallback(async () => {
    const start = new Date(periodStartStr + "T00:00:00");
    const end = new Date(periodEndStr + "T23:59:59.999");
    setBusy(true);
    try {
      const [sum, list] = await Promise.all([
        summarizeFinancialPeriod({ start, end }),
        listFinancialTransactions({ start, end }),
      ]);
      if (!sum.success || !sum.data) {
        toast.error(sum.success ? "Resumo indisponível." : sum.error);
      } else {
        setSummary(sum.data);
      }
      if (!list.success || !list.data) {
        toast.error(list.success ? "Lançamentos indisponíveis." : list.error);
      } else {
        setTxRows(list.data);
      }
    } finally {
      setBusy(false);
    }
  }, [periodEndStr, periodStartStr]);

  useEffect(() => {
    loadPatients().catch(() => toast.error("Erro ao carregar pacientes"));
  }, [loadPatients]);

  useEffect(() => {
    loadCatalog().catch(() => toast.error("Erro ao carregar serviços"));
  }, [loadCatalog]);

  useEffect(() => {
    loadPeriod().catch(() => toast.error("Erro ao carregar período"));
  }, [loadPeriod]);

  useEffect(() => {
    loadPatientPurchasesPanel(purchasePatientId).catch(() => undefined);
  }, [purchasePatientId, loadPatientPurchasesPanel]);

  useEffect(() => {
    if (!purchasePatientId && patients.length > 0) {
      setPurchasePatientId(patients[0].id);
    }
  }, [purchasePatientId, patients]);

  useEffect(() => {
    if (purchaseServiceId !== "") return;
    const first = services.find((s) => s.active);
    if (!first) return;
    setPurchaseServiceId(first.id);
    setPurchasePriceRaw((first.defaultPriceCents / 100).toFixed(2).replace(".", ","));
  }, [purchaseServiceId, services]);

  useEffect(() => {
    void getMyPlanLimits().then((r) => {
      if (!r.success || !r.limits) return;
      setFinancePlan({
        maxAudioMinutes: r.limits.maxAudioMinutes,
        officeFinanceAllowsImageUpload: r.officeFinanceAllowsImageUpload ?? false,
        canUseFinanceAssistant: r.canUseFinanceAssistant === true,
      });
    });
  }, []);

  useEffect(() => {
    return () => {
      if (financeTimerRef.current) {
        clearInterval(financeTimerRef.current);
        financeTimerRef.current = null;
      }
      financeStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const financeRecordingCapSeconds = useMemo(() => {
    if (financePlan == null) return 120;
    if (!Number.isFinite(financePlan.maxAudioMinutes)) return 7200;
    return Math.max(30, Math.floor(financePlan.maxAudioMinutes * 60));
  }, [financePlan]);

  useEffect(() => {
    if (!financeRecording || !financeRecorderRef.current) return;
    if (financeElapsedSec + 2 < financeRecordingCapSeconds) return;
    try {
      financeRecorderRef.current.stop();
    } catch {
      /* ignore */
    }
  }, [financeRecording, financeElapsedSec, financeRecordingCapSeconds]);

  const activeServices = services.filter((s) => s.active);

  function clearFinanceAudioTimer() {
    if (financeTimerRef.current) {
      clearInterval(financeTimerRef.current);
      financeTimerRef.current = null;
    }
  }

  async function startFinanceAiRecording() {
    if (financeRecording || extractingAi || busy) return;
    try {
      discardFinanceRecordingRef.current = false;
      setFinanceRecordedBlob(null);
      clearFinanceAudioTimer();
      financeTickRef.current = 0;
      setFinanceElapsedSec(0);
      financeChunksRef.current = [];
      financeSecAtStopRef.current = 0;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      financeStreamRef.current = stream;
      const opts = getSupportedRecorderMimeOptions();
      const recorder = opts ? new MediaRecorder(stream, opts) : new MediaRecorder(stream);
      recorder.ondataavailable = (evt) => {
        if (evt.data.size > 0) financeChunksRef.current.push(evt.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        clearFinanceAudioTimer();
        financeRecorderRef.current = null;
        financeStreamRef.current = null;
        setFinanceRecording(false);
        if (discardFinanceRecordingRef.current) {
          discardFinanceRecordingRef.current = false;
          financeTickRef.current = 0;
          setFinanceElapsedSec(0);
          return;
        }
        financeSecAtStopRef.current = financeTickRef.current;
        const recorderMime =
          recorder.mimeType.split(";")[0]?.trim().toLowerCase() ||
          opts?.mimeType.split(";")[0]?.trim().toLowerCase() ||
          "audio/webm";
        const blob = new Blob(financeChunksRef.current, {
          type: recorderMime || "audio/webm",
        });
        if (blob.size > 0) {
          setFinanceRecordedBlob(blob);
        }
        financeTickRef.current = 0;
        setFinanceElapsedSec(0);
      };

      recorder.start();
      financeRecorderRef.current = recorder;
      setFinanceRecording(true);
      financeTickRef.current = 0;

      financeTimerRef.current = setInterval(() => {
        financeTickRef.current += 1;
        const next = financeTickRef.current;
        setFinanceElapsedSec(next);
        if (financeRecorderRef.current && next >= financeRecordingCapSeconds) {
          try {
            financeRecorderRef.current.stop();
          } catch {
            /* ignore */
          }
        }
      }, 1000);
    } catch {
      toast.error("Não foi possível iniciar o microfone.");
      setFinanceRecording(false);
      financeTickRef.current = 0;
      setFinanceElapsedSec(0);
    }
  }

  function discardFinanceAiRecording() {
    if (!financeRecording && !financeRecordedBlob) return;
    if (financeRecording) {
      discardFinanceRecordingRef.current = true;
      try {
        financeRecorderRef.current?.stop();
      } catch {
        clearFinanceAudioTimer();
        financeStreamRef.current?.getTracks().forEach((t) => t.stop());
        financeRecorderRef.current = null;
        financeStreamRef.current = null;
        financeTickRef.current = 0;
        setFinanceElapsedSec(0);
        setFinanceRecording(false);
      }
    } else {
      setFinanceRecordedBlob(null);
    }
  }

  function onFinanceAiImagesPick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []).filter((f) => f.size > 0);
    if (!picked.length) return;
    if (!financePlan?.officeFinanceAllowsImageUpload) {
      toast.error("Seu plano só permite IA por áudio. Faça upgrade para anexar comprovantes.");
      setFinanceImageInputKey((x) => x + 1);
      return;
    }
    setAiImageFiles((prev) => [...prev, ...picked].slice(0, MAX_FINANCE_AI_ATTACHMENTS));
    setFinanceImageInputKey((x) => x + 1);
    e.target.value = "";
  }

  function removeFinanceAiImage(idx: number) {
    setAiImageFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  function applyFinanceExtractionEnvelope(env: OfficeFinanceExtractionEnvelope, patientIdFallback: string) {
    env.warnings.forEach((msg) =>
      toast.warning(msg, {
        duration: 7000,
      }),
    );

    const m = env.model;
    const meth = (
      guess: FinancialTransactionMethod | undefined | null
    ): FinancialTransactionMethod | null => {
      if (!guess) return null;
      if (guess in METHOD_PT) return guess as FinancialTransactionMethod;
      return null;
    };

    if (env.suggestedOccurredYyyyMmDd?.match(/^\d{4}-\d{2}-\d{2}$/)) {
      setTxDateStr(env.suggestedOccurredYyyyMmDd);
    }

    const paymentGuess = meth(m.paymentMethodGuess ?? null);
    if (paymentGuess) {
      setPaymentMethod(paymentGuess);
      setTxMethod(paymentGuess);
    }

    if (m.registerSalePaymentGuess !== null && m.registerSalePaymentGuess !== undefined) {
      setRegisterPayment(m.registerSalePaymentGuess);
    }

    if (m.recordType === "patient_sale") {
      const pid = env.resolvedPatientId ?? patientIdFallback;
      if (pid) setPurchasePatientId(pid);
      const sid = env.resolvedProfessionalServiceId;
      if (sid && activeServices.some((s) => s.id === sid)) {
        setPurchaseServiceId(sid);
      }

      const cents = env.suggestedAgreedPriceCents ?? null;
      if (cents !== null && cents > 0) {
        setPurchasePriceRaw((cents / 100).toFixed(2).replace(".", ","));
      }

      const pt = m.purchaseTypeGuess;
      if (pt === "PACKAGE") {
        setPurchaseType("PACKAGE");
        const sess = m.packageSessionsGuess;
        if (sess && sess >= 2) {
          setPurchasePackageSessions(String(sess));
        }
      } else {
        setPurchaseType("SINGLE");
      }

      if (m.narrativeSummaryPt) {
        setPurchaseNotes((prev) =>
          `${m.narrativeSummaryPt}${prev.trim() ? `\n\n${prev}` : ""}`.slice(0, 4000),
        );
      }
      toast.success("Formulário de venda atualizado pela IA — confira valores e paciente.");
    } else if (m.recordType === "standalone_transaction") {
      const cents = env.suggestedStandaloneAmountCents ?? null;
      if (cents !== null && cents > 0) {
        setTxAmountRaw((cents / 100).toFixed(2).replace(".", ","));
      }
      if (m.transactionKindGuess === "EXPENSE") {
        setTxKind("EXPENSE");
      } else {
        setTxKind("INCOME");
      }
      const px = env.resolvedPatientId;
      setTxPatientId(px ?? "");
      if (m.narrativeSummaryPt) {
        setTxDescription((m.narrativeSummaryPt ?? "").slice(0, 2000));
      }
      toast.success("Lançamento avulso sugerido — confira antes de guardar.");
    } else if (m.recordType === "unclear") {
      toast.info(
        "A IA não teve informação suficiente. Grave com mais contexto ou anexe foto/PDF do comprovante.",
        { duration: 8000 },
      );
      if (m.narrativeSummaryPt) setPurchaseNotes(m.narrativeSummaryPt.slice(0, 4000));
    }

    void loadPatientPurchasesPanel(env.resolvedPatientId || patientIdFallback || purchasePatientId).catch(
      () => undefined,
    );
    void loadPeriod().catch(() => undefined);
  }

  async function submitFinanceAiExtract() {
    const hasBlob = !!(financeRecordedBlob && financeRecordedBlob.size > 0);
    const hasFiles = aiImageFiles.length > 0;
    if (!hasBlob && !hasFiles) {
      toast.error("Grave um áudio curto ou anexe imagem/PDF do comprovante.");
      return;
    }
    if (financeRecording) {
      toast.error("Finalize a gravação antes de enviar.");
      return;
    }
    if (hasFiles && !financePlan?.officeFinanceAllowsImageUpload) {
      toast.error("Plano gratuito: use só áudio. Faça upgrade para anexar comprovantes.");
      return;
    }

    setExtractingAi(true);
    try {
      const fd = new FormData();
      if (hasBlob && financeRecordedBlob) {
        const baseMime =
          financeRecordedBlob.type.split(";")[0]?.trim().toLowerCase() || "audio/webm";
        const ext = fileExtensionForAudioBlob(baseMime);
        fd.append(
          "audio",
          new File([financeRecordedBlob], `consultorio-ai.${ext}`, { type: baseMime }),
        );
        fd.append(
          "audioDurationSec",
          String(Math.min(financeSecAtStopRef.current || 0, financeRecordingCapSeconds)),
        );
      }

      aiImageFiles.forEach((file) => {
        fd.append("imageFiles", file);
      });

      const res = await fetch("/api/office-finance/extract", {
        method: "POST",
        body: fd,
      });

      let data: OfficeFinanceAiExtractPayload | null = null;

      if (res.status === 202) {
        toast.info(
          "Áudio longo ou ficheiro volumoso: extrair em segundo plano (mesmo limiar da Nova Evolução). Aguarde alguns instantes…",
          { duration: 8000 },
        );
        const queued = (await res.json().catch(() => null)) as Partial<{
          jobId?: string;
        }> | null;
        if (typeof queued?.jobId !== "string" || queued.jobId.length < 4) {
          toast.error("Resposta de fila assíncrona inválida.");
          return;
        }
        try {
          const polled = await pollOfficeFinanceExtractionUntilDone(queued.jobId);
          data = polled as OfficeFinanceAiExtractPayload;
        } catch (pollErr) {
          toast.error(
            pollErr instanceof Error
              ? pollErr.message
              : "Falha ao aguardar resultado do processamento.",
          );
          return;
        }
      } else {
        const dataUnknown: unknown = await res.json().catch(() => null);
        data = dataUnknown as OfficeFinanceAiExtractPayload;
        if (!res.ok) {
          toast.error(
            typeof data?.error === "string" && data.error.length > 0
              ? data.error
              : "Pedido rejeitado pelo servidor.",
          );
          return;
        }
      }

      if (!data?.success || !data.envelope) {
        toast.error(
          typeof data?.error === "string" && data.error.length > 0
            ? data.error
            : "Não foi possível interpretar o registro.",
        );
        return;
      }

      applyFinanceExtractionEnvelope(
        data.envelope,
        purchasePatientId || (patients[0]?.id ?? ""),
      );

      setAiImageFiles([]);
      setFinanceRecordedBlob(null);
      financeSecAtStopRef.current = 0;
      setFinanceImageInputKey((k) => k + 1);
    } finally {
      setExtractingAi(false);
    }
  }

  async function handleSaveService(e: React.FormEvent) {
    e.preventDefault();
    const cents = rawMoneyToCents(svcPriceRaw);
    if (cents === null) {
      toast.error("Preço inválido.");
      return;
    }
    setBusy(true);
    try {
      const res = await upsertProfessionalService({
        ...(editingSvcId ? { id: editingSvcId } : {}),
        name: svcName,
        description: svcDesc || undefined,
        defaultPriceCents: cents,
      });
      if (!res.success) toast.error(res.error);
      else {
        toast.success(editingSvcId ? "Serviço atualizado." : "Serviço criado.");
        setSvcName("");
        setSvcDesc("");
        setSvcPriceRaw("");
        setEditingSvcId(null);
        await loadCatalog();
      }
    } finally {
      setBusy(false);
    }
  }

  function startEditSvc(svc: (typeof services)[number]) {
    setEditingSvcId(svc.id);
    setSvcName(svc.name);
    setSvcDesc(svc.description ?? "");
    setSvcPriceRaw((svc.defaultPriceCents / 100).toFixed(2).replace(".", ","));
  }

  async function toggleSvcActive(svc: (typeof services)[number]) {
    setBusy(true);
    try {
      const res = await upsertProfessionalService({
        id: svc.id,
        name: svc.name,
        description: svc.description ?? undefined,
        defaultPriceCents: svc.defaultPriceCents,
        active: !svc.active,
      });
      if (!res.success) toast.error(res.error);
      else {
        toast.success(!svc.active ? "Serviço reativado." : "Serviço desativado.");
        await loadCatalog();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePurchaseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!purchasePatientId || !purchaseServiceId) {
      toast.error("Selecione paciente e serviço.");
      return;
    }
    const cents = rawMoneyToCents(purchasePriceRaw);
    if (cents === null || cents === 0) {
      toast.error("Valor da venda inválido.");
      return;
    }

    const payload = {
      patientId: purchasePatientId,
      professionalServiceId: purchaseServiceId,
      type: purchaseType,
      agreedPriceCents: cents,
      sessionCountTotal: purchaseType === "PACKAGE" ? Number(purchasePackageSessions) || 0 : 1,
      notes: purchaseNotes || undefined,
      registerIncomePayment: registerPayment,
      paymentMethod: registerPayment ? paymentMethod : undefined,
      paymentOccurredAt: registerPayment ? new Date(txDateStr + "T12:00:00") : undefined,
      paymentDescription: undefined,
    };
    setBusy(true);
    try {
      const res = await createPatientPurchase(payload);
      if (!res.success) toast.error(res.error);
      else {
        toast.success("Registro criado.");
        await loadPatientPurchasesPanel(purchasePatientId);
        await loadPeriod();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleTxSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cents = rawMoneyToCents(txAmountRaw);
    if (cents === null || cents <= 0) {
      toast.error("Valor inválido.");
      return;
    }
    setBusy(true);
    try {
      const res = await createFinancialTransaction({
        kind: txKind,
        amountCents: cents,
        occurredAt: new Date(txDateStr + "T12:00:00"),
        method: txMethod,
        description: txDescription || undefined,
        patientId: txPatientId === "" ? undefined : txPatientId,
      });
      if (!res.success) toast.error(res.error);
      else {
        toast.success("Lançamento criado.");
        setTxAmountRaw("");
        setTxDescription("");
        await loadPeriod();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleConsumeSession(sessionId: string) {
    setBusy(true);
    try {
      const res = await consumeServiceSessionManual({ sessionId });
      if (!res.success) toast.error(res.error);
      else {
        toast.success("Sessão marcada como realizada.");
        await loadPatientPurchasesPanel(purchasePatientId);
        await loadPeriod();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-14 text-slate-900 dark:text-slate-50">
      <div className="container mx-auto max-w-7xl px-4 py-8">
        <div className="mb-8">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
            <Wallet className="h-8 w-8 text-emerald-600 dark:text-emerald-400" aria-hidden />
            Consultório financeiro
          </h1>
          <p className="mt-2 text-slate-600 dark:text-slate-400 max-w-2xl">
            Catálogo de serviços, vendas ao paciente, lançamentos de caixa e consumo automático de sessões
            quando há evolução ou marcação realizada na agenda (até uma sessão automática por dia por paciente).
          </p>
        </div>

        {(loadingPatients || busy) && (
          <div className="mb-4 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Atualizando…
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <ProFeatureGate
            allowed={financePlan?.canUseFinanceAssistant === true}
            title="Assistente financeiro"
            description="Registre entradas, despesas e vendas por texto, áudio ou comprovante com IA."
            upsellMessage="O assistente financeiro com IA está disponível no plano PRO. Os formulários manuais e relatórios abaixo continuam acessíveis em todos os planos."
          >
            <FinanceAgentBox
              patients={patients}
              services={services}
              allowImageUpload={financePlan?.officeFinanceAllowsImageUpload ?? false}
              maxAudioMinutes={financePlan?.maxAudioMinutes ?? 120}
              onChanged={() => {
                setReportReloadKey((k) => k + 1);
                void loadPeriod();
                void loadPatientPurchasesPanel(purchasePatientId);
              }}
              onPatientCreated={() => void loadPatients()}
            />
          </ProFeatureGate>

          <Card className="border-indigo-200/80 bg-gradient-to-b from-indigo-50/80 to-white shadow-sm dark:border-indigo-500/30 dark:from-indigo-950/40 dark:to-slate-900 lg:col-span-2">
            <CardHeader>
              <CardTitle>Venda/pacote com áudio ou comprovante (IA)</CardTitle>
              <CardDescription>
                Descreva a venda ou leitura do comprovante em voz alta, ou envie foto/PDF. A IA sugere valores nos
                formulários abaixo para você revisar antes de registar. Acima do limiar da Nova Evolução (≈3 min ou ~6
                MB, configurável), o áudio entra em fila em segundo plano e esta página aguarda o resultado.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {financePlan == null ? (
                <p className="text-sm text-slate-500">A carregar limites da sua conta…</p>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium">
                    {Number.isFinite(financePlan.maxAudioMinutes)
                      ? `Áudio até ~${financePlan.maxAudioMinutes} minutos por pedido`
                      : "Limite alto de tempo de áudio no seu plano"}
                  </span>
                  .
                  {!financePlan.officeFinanceAllowsImageUpload
                    ? " Com o plano atual só pode usar áudio; faça upgrade (STARTER/PRO) para anexar comprovante em imagem ou PDF."
                    : ` Pode também anexar até ${MAX_FINANCE_AI_ATTACHMENTS} ficheiros (imagem ou PDF, até ~4 MB cada).`}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                {!financeRecording ? (
                  <Button
                    type="button"
                    variant="outline"
                    className={outlineFinanceBtn}
                    disabled={financePlan === null || extractingAi || busy}
                    onClick={() => void startFinanceAiRecording()}
                  >
                    <Mic className="mr-2 h-4 w-4" aria-hidden /> Gravar descrição
                  </Button>
                ) : (
                  <>
                    <RecordingDurationMarker
                      elapsedSeconds={financeElapsedSec}
                      maxSeconds={financeRecordingCapSeconds}
                    />
                    <Button
                      type="button"
                      variant="default"
                      className="bg-indigo-600 hover:bg-indigo-700 text-white"
                      onClick={() => {
                        discardFinanceRecordingRef.current = false;
                        try {
                          financeRecorderRef.current?.stop();
                        } catch {
                          /* ignorar */
                        }
                      }}
                    >
                      <Square className="mr-2 h-4 w-4" aria-hidden />
                      Parar
                    </Button>
                    <Button type="button" variant="ghost" onClick={() => discardFinanceAiRecording()}>
                      Descartar
                    </Button>
                  </>
                )}
                <label className={cn(outlineFinanceBtn, "inline-flex cursor-pointer items-center rounded-md border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900")}>
                  <Upload className="mr-2 h-4 w-4" aria-hidden />
                  Anexar comprovante
                  <input
                    key={financeImageInputKey}
                    type="file"
                    className="sr-only"
                    accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
                    multiple
                    disabled={
                      extractingAi ||
                      financePlan?.officeFinanceAllowsImageUpload !== true ||
                      aiImageFiles.length >= MAX_FINANCE_AI_ATTACHMENTS
                    }
                    onChange={onFinanceAiImagesPick}
                  />
                </label>
              </div>
              {financeRecordedBlob && financeRecordedBlob.size > 0 && !financeRecording && (
                <p className="text-sm font-medium text-indigo-800 dark:text-indigo-300">
                  Áudio gravado ({(financeRecordedBlob.size / 1024).toFixed(0)} KB) — será enviado à IA.
                </p>
              )}
              {aiImageFiles.length > 0 && (
                <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-300">
                  {aiImageFiles.map((f, idx) => (
                    <li key={`${f.name}-${idx}`} className="flex items-center justify-between gap-2 rounded-md bg-slate-100 px-2 py-1 dark:bg-slate-800/70">
                      <span className="truncate">{f.name}</span>
                      <Button type="button" size="sm" variant="ghost" aria-label={`Remover ${f.name}`} onClick={() => removeFinanceAiImage(idx)}>
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white"
                  disabled={extractingAi || busy || financeRecording || financePlan === null}
                  onClick={() => void submitFinanceAiExtract()}
                >
                  {extractingAi ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Interpretando…
                    </>
                  ) : (
                    "Interpretar com IA e preencher formulários"
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          <FinancePeriodReport reloadKey={reportReloadKey} />

          <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
            <CardHeader>
              <CardTitle>Lançamentos por intervalo personalizado</CardTitle>
              <CardDescription>Lista detalhada de receitas e despesas entre duas datas</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-3">
                <div>
                  <Label htmlFor="p-start">Início</Label>
                  <Input
                    id="p-start"
                    type="date"
                    value={periodStartStr}
                    onChange={(e) => setPeriodStartStr(e.target.value)}
                    className="w-44"
                  />
                </div>
                <div>
                  <Label htmlFor="p-end">Fim</Label>
                  <Input
                    id="p-end"
                    type="date"
                    value={periodEndStr}
                    onChange={(e) => setPeriodEndStr(e.target.value)}
                    className="w-44"
                  />
                </div>
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="outline"
                    className={outlineFinanceBtn}
                    onClick={() => loadPeriod()}
                  >
                    Aplicar período
                  </Button>
                </div>
              </div>

              {summary && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                    <p className="text-xs uppercase text-slate-500 dark:text-slate-400">Receitas</p>
                    <p className="text-lg font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatBrlFromCents(summary.incomeCents)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                    <p className="text-xs uppercase text-slate-500 dark:text-slate-400">Despesas</p>
                    <p className="text-lg font-semibold text-red-700 dark:text-red-400">
                      {formatBrlFromCents(summary.expenseCents)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                    <p className="text-xs uppercase text-slate-500 dark:text-slate-400">Saldo período</p>
                    <p
                      className={cn(
                        "text-lg font-semibold",
                        summary.netCents >= 0
                          ? "text-slate-900 dark:text-slate-50"
                          : "text-orange-700 dark:text-orange-400",
                      )}
                    >
                      {formatBrlFromCents(summary.netCents)}
                    </p>
                  </div>
                </div>
              )}

              <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                {txRows.length === 0 ? (
                  <p className="p-4 text-sm text-slate-500">Sem lançamentos neste período.</p>
                ) : (
                  <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {txRows.map((t) => (
                      <li key={t.id} className="flex flex-wrap items-center gap-2 p-3 text-sm">
                        <Badge variant={t.kind === "INCOME" ? "default" : "secondary"}>
                          {KIND_PT[t.kind]}
                        </Badge>
                        <span className="font-medium">{formatBrlFromCents(t.amountCents)}</span>
                        <span className="text-slate-500">{METHOD_PT[t.method]}</span>
                        <span className="text-slate-400">
                          {new Date(t.occurredAt).toLocaleDateString("pt-BR")}
                        </span>
                        {t.description && (
                          <span className="w-full text-slate-600 dark:text-slate-400">{t.description}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardHeader>
              <CardTitle>Serviços e preços</CardTitle>
              <CardDescription>Usados nas vendas e sugestão de valor padrão</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <form onSubmit={handleSaveService} className="space-y-3">
                <div>
                  <Label htmlFor="svc-name">Nome do serviço</Label>
                  <Input id="svc-name" value={svcName} onChange={(e) => setSvcName(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="svc-price">Valor padrão (R$)</Label>
                  <Input
                    id="svc-price"
                    inputMode="decimal"
                    placeholder="250,00"
                    value={svcPriceRaw}
                    onChange={(e) => setSvcPriceRaw(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="svc-desc">Descrição (opcional)</Label>
                  <Textarea id="svc-desc" value={svcDesc} onChange={(e) => setSvcDesc(e.target.value)} rows={3} />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={busy}>
                    {editingSvcId ? "Salvar alterações" : "Adicionar ao catálogo"}
                  </Button>
                  {editingSvcId && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setEditingSvcId(null);
                        setSvcName("");
                        setSvcDesc("");
                        setSvcPriceRaw("");
                      }}
                    >
                      Cancelar edição
                    </Button>
                  )}
                </div>
              </form>

              <ul className="space-y-2">
                {services.length === 0 ? (
                  <li className="text-sm text-slate-500">Nenhum serviço cadastrado.</li>
                ) : (
                  services.map((svc) => (
                    <li
                      key={svc.id}
                      className={cn(
                        "flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between",
                        svc.active
                          ? "border-slate-200 dark:border-slate-700"
                          : "border-slate-300 bg-slate-100 opacity-75 dark:border-slate-700 dark:bg-slate-900/70",
                      )}
                    >
                      <div>
                        <p className="font-medium">
                          {svc.name}{" "}
                          {!svc.active && (
                            <Badge variant="secondary" className="ml-2">
                              Inativo
                            </Badge>
                          )}
                        </p>
                        <p className="text-sm text-emerald-700 dark:text-emerald-400">
                          Padrão: {formatBrlFromCents(svc.defaultPriceCents)}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => startEditSvc(svc)}>
                          Editar
                        </Button>
                        <Button type="button" size="sm" variant="outline" onClick={() => toggleSvcActive(svc)}>
                          {svc.active ? "Desativar" : "Reativar"}
                        </Button>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </CardContent>
          </Card>

          <RecurringExpensesPanel
            onChanged={() => {
              setReportReloadKey((k) => k + 1);
              void loadPeriod();
            }}
          />

          <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <CardHeader>
              <CardTitle>Venda ao paciente</CardTitle>
              <CardDescription>Consulta única ou pacote de sessões</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePurchaseSubmit} className="space-y-3">
                <div>
                  <Label htmlFor="pp-patient">Paciente</Label>
                  <select
                    id="pp-patient"
                    className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm shadow-sm dark:border-slate-700 dark:bg-slate-900"
                    value={purchasePatientId}
                    onChange={(e) => setPurchasePatientId(e.target.value)}
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="pp-svc">Serviço</Label>
                  <select
                    id="pp-svc"
                    className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm shadow-sm dark:border-slate-700 dark:bg-slate-900"
                    value={purchaseServiceId}
                    onChange={(e) => {
                      setPurchaseServiceId(e.target.value);
                      const s = activeServices.find((x) => x.id === e.target.value);
                      if (s)
                        setPurchasePriceRaw((s.defaultPriceCents / 100).toFixed(2).replace(".", ","));
                    }}
                  >
                    {activeServices.length === 0 ? (
                      <option value="">Cadastre um serviço ativo</option>
                    ) : (
                      activeServices.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="purchaseType"
                      checked={purchaseType === "SINGLE"}
                      onChange={() => setPurchaseType("SINGLE")}
                    />
                    Consulta única
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="purchaseType"
                      checked={purchaseType === "PACKAGE"}
                      onChange={() => setPurchaseType("PACKAGE")}
                    />
                    Pacote
                  </label>
                </div>
                {purchaseType === "PACKAGE" && (
                  <div>
                    <Label htmlFor="pkg-n">Número de sessões</Label>
                    <Input
                      id="pkg-n"
                      type="number"
                      min={2}
                      value={purchasePackageSessions}
                      onChange={(e) => setPurchasePackageSessions(e.target.value)}
                    />
                  </div>
                )}
                <div>
                  <Label htmlFor="pp-price">Valor combinado (R$)</Label>
                  <Input
                    id="pp-price"
                    inputMode="decimal"
                    value={purchasePriceRaw}
                    onChange={(e) => setPurchasePriceRaw(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="pp-notes">Notas internas</Label>
                  <Textarea id="pp-notes" value={purchaseNotes} onChange={(e) => setPurchaseNotes(e.target.value)} rows={2} />
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={registerPayment}
                    onChange={(e) => setRegisterPayment(e.target.checked)}
                  />
                  Registrar receita no período nesta data (caixa)
                </label>
                {registerPayment && (
                  <>
                    <div>
                      <Label htmlFor="pay-m">Forma de pagamento da venda</Label>
                      <select
                        id="pay-m"
                        className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as FinancialTransactionMethod)}
                      >
                        {(Object.entries(METHOD_PT) as Array<[FinancialTransactionMethod, string]>).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label htmlFor="pay-d">Data do recebimento</Label>
                      <Input id="pay-d" type="date" value={txDateStr} onChange={(e) => setTxDateStr(e.target.value)} />
                    </div>
                  </>
                )}
                <Button type="submit" className="w-full" disabled={busy || activeServices.length === 0}>
                  Registrar venda / pacote
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
            <CardHeader>
              <CardTitle>Sessões do paciente e consumo manual</CardTitle>
              <CardDescription>
                O sistema pode consumir automaticamente ao registrar evolução ou concluir agenda; aqui você
                ajusta manualmente.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-4">
                <Label htmlFor="ph-patient">Paciente para detalhar</Label>
                <select
                  id="ph-patient"
                  className="mt-1 flex h-10 max-w-lg rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                  value={purchasePatientId}
                  onChange={(e) => setPurchasePatientId(e.target.value)}
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              {!purchaseHistory || purchaseHistory.length === 0 ? (
                <p className="text-sm text-slate-500">Este paciente ainda não tem compras registradas.</p>
              ) : (
                <ul className="space-y-4">
                  {purchaseHistory.map((row) => (
                    <li
                      key={row.purchase.id}
                      className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                    >
                      <div className="flex flex-wrap items-baseline gap-2">
                        <p className="font-semibold">{row.purchase.serviceName}</p>
                        <Badge variant="outline">{row.purchase.type === "SINGLE" ? "Única" : "Pacote"}</Badge>
                        <span className="text-sm text-slate-500">{formatBrlFromCents(row.purchase.agreedPriceCents)}</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {row.pendingCount} pendente(s) · {row.consumedCount} realizada(s) · total{" "}
                        {row.sessions.length}
                      </p>
                      <ul className="mt-3 space-y-2">
                        {row.sessions.map((s) => (
                          <li
                            key={s.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/70"
                          >
                            <span>
                              #{s.sequence} · {s.status}
                              {s.consumedAt && (
                                <span className="ml-2 text-xs text-slate-500">
                                  {new Date(s.consumedAt).toLocaleString("pt-BR")}
                                </span>
                              )}
                            </span>
                            {s.status === "PENDING" && (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => handleConsumeSession(s.id)}
                              >
                                Marcar realizada manualmente
                              </Button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
            <CardHeader>
              <CardTitle>Lançamento avulso (receita ou despesa)</CardTitle>
              <CardDescription>Aluguel de sala, materiais, receitas fora da venda de pacote etc.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleTxSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <Label htmlFor="tv-kind">Tipo</Label>
                  <select
                    id="tv-kind"
                    className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                    value={txKind}
                    onChange={(e) => setTxKind(e.target.value as FinancialTransactionKind)}
                  >
                    <option value="INCOME">{KIND_PT.INCOME}</option>
                    <option value="EXPENSE">{KIND_PT.EXPENSE}</option>
                  </select>
                </div>
                <div>
                  <Label htmlFor="tv-val">Valor (R$)</Label>
                  <Input
                    id="tv-val"
                    inputMode="decimal"
                    value={txAmountRaw}
                    onChange={(e) => setTxAmountRaw(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="tv-d">Data</Label>
                  <Input id="tv-d" type="date" value={txDateStr} onChange={(e) => setTxDateStr(e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="tv-m">Forma</Label>
                  <select
                    id="tv-m"
                    className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                    value={txMethod}
                    onChange={(e) => setTxMethod(e.target.value as FinancialTransactionMethod)}
                  >
                    {(Object.entries(METHOD_PT) as Array<[FinancialTransactionMethod, string]>).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="tv-patient">Paciente (opcional)</Label>
                  <select
                    id="tv-patient"
                    className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
                    value={txPatientId}
                    onChange={(e) => setTxPatientId(e.target.value)}
                  >
                    <option value="">— Não aplicável —</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="lg:col-span-4">
                  <Label htmlFor="tv-desc">Descrição</Label>
                  <Textarea id="tv-desc" value={txDescription} onChange={(e) => setTxDescription(e.target.value)} rows={2} />
                </div>
                <div className="lg:col-span-4">
                  <Button type="submit" variant="outline" className={outlineFinanceBtn} disabled={busy}>
                    Adicionar lançamento
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
