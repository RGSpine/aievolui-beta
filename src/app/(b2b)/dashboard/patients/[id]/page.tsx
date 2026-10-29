"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { 
  Calendar, 
  FileText, 
  Loader2,
  Plus,
  Download,
  Stethoscope,
  TrendingUp,
  Clock,
  Activity,
  Trash2,
  RefreshCw,
  Bot,
  Copy,
  UserRound,
  Pencil,
} from "lucide-react";
import { PatientClinicalCaseHighlights } from "@/components/dashboard/PatientClinicalCaseHighlights";
import { PatientClinicalReviewEditor } from "@/components/dashboard/PatientClinicalReviewEditor";
import { EvolutionClinicalTextEditor } from "@/components/dashboard/EvolutionClinicalTextEditor";
import { PatientAgendaColorPicker } from "@/components/dashboard/PatientAgendaColorPicker";
import { PatientFiscalPanel } from "@/components/dashboard/PatientFiscalPanel";
import { PatientServicesPanel } from "@/components/dashboard/finances/PatientServicesPanel";
import { PatientSharedUpdatesPanel } from "@/components/dashboard/PatientSharedUpdatesPanel";
import { PatientShareToggle } from "@/components/dashboard/team/PatientShareToggle";
import { ShareButton } from "@/components/ui/ShareButton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  getPatientDetails,
  deleteEvolution,
  updatePatientSummary,
  type PatientDetails,
} from "@/app/actions/patient";
import { getCurrentPlan } from "@/app/actions/billing";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { useTheme } from "@/components/theme/ClinicalThemeProvider";
import { getClinicalCalmChartColors } from "@/lib/chart-colors";
import { VisualProgress } from "@/components/dashboard/VisualProgress";
import { PatientEvolutionArtifacts } from "@/components/dashboard/PatientEvolutionArtifacts";
import { PatientExamFolder } from "@/components/dashboard/PatientExamFolder";
import { EsterBrandName } from "@/components/dashboard/clinical-chat/EsterBrandName";
import { getPatientDocumentsAccess } from "@/app/actions/patient-exams";
import { PatientProfileEditPanel } from "@/components/dashboard/PatientProfileEditPanel";
import { PatientHealthJournalPanel } from "@/components/dashboard/PatientHealthJournalPanel";
import {
  PatientFichaHistoryImport,
  PatientFichaHistoryImportButton,
} from "@/components/dashboard/PatientFichaHistoryImport";
import { downloadPatientEvolutionPdf } from "@/app/actions/evolution-download";
import { PatientEvolutionPdfAutoDownload } from "@/components/patients/PatientEvolutionPdfAutoDownload";
import { triggerEvolutionPdfDownload } from "@/lib/evolution-pdf-download";

export default function PatientDetailsPage() {
  const params = useParams();
  const patientId = params.id as string;
  
  const [isLoading, setIsLoading] = useState(true);
  const [patient, setPatient] = useState<PatientDetails | null>(null);
  const [isRefreshingSummary, setIsRefreshingSummary] = useState(false);
  const [clinicalReviewOpen, setClinicalReviewOpen] = useState(false);
  const [editingEvolution, setEditingEvolution] = useState<{ id: string; dateLabel: string } | null>(
    null,
  );
  const [deleteConfirm, setDeleteConfirm] = useState<{ show: boolean; evolutionId: string }>({
    show: false,
    evolutionId: "",
  });
  const [isDeleting, setIsDeleting] = useState(false);
  const [userPlan, setUserPlan] = useState<string>("BASICO");
  const [examTabAllowed, setExamTabAllowed] = useState(false);
  const [examUploadAllowed, setExamUploadAllowed] = useState(false);
  const isStarterPlus = userPlan === "PROFISSIONAL" || userPlan === "PREMIUM";
  const [activeTab, setActiveTab] = useState<
    "cadastro" | "history" | "visual" | "exams" | "services" | "mapa"
  >("history");
  const [cadastroEditorOpen, setCadastroEditorOpen] = useState(false);
  const [historyImportOpen, setHistoryImportOpen] = useState(false);
  const [downloadingEvolutionId, setDownloadingEvolutionId] = useState<string | null>(null);
  const [highlightSessionId, setHighlightSessionId] = useState<string | null>(null);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const chartColors = getClinicalCalmChartColors(isDark);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const tab = q.get("tab");
    if (tab === "cadastro") {
      setCadastroEditorOpen(true);
      setActiveTab("history");
    } else if (
      tab === "services" ||
      tab === "history" ||
      tab === "visual" ||
      tab === "exams" ||
      tab === "mapa"
    ) {
      setActiveTab(tab);
    }
    const sessionId = q.get("session")?.trim();
    if (sessionId) {
      setHighlightSessionId(sessionId);
    }
  }, []);

  const reloadPatientDetails = useCallback(async () => {
    const result = await getPatientDetails(patientId);
    if (result.success && result.patient) {
      setPatient(result.patient);
    }
  }, [patientId]);

  // Carregar dados do paciente
  useEffect(() => {    let cancelled = false;

    const loadPatient = async () => {
      setIsLoading(true);
      setPatient(null);
      try {
        const [result, planResult, examAccessResult] = await Promise.all([
          getPatientDetails(patientId),
          getCurrentPlan(),
          getPatientDocumentsAccess(),
        ]);

        if (cancelled) return;

        if (planResult.success && planResult.plan) {
          setUserPlan(planResult.plan);
        }

        if (examAccessResult.success) {
          setExamTabAllowed(!!examAccessResult.tabAllowed);
          setExamUploadAllowed(!!examAccessResult.manualUploadAllowed);
        }

        if (!result.success || !result.patient) {
          toast.error(result.error || "Erro ao carregar paciente");
          setPatient(null);
          return;
        }

        setPatient(result.patient);
      } catch (error) {
        if (cancelled) return;
        console.error("Erro ao carregar paciente:", error);
        toast.error("Erro ao carregar paciente");
        setPatient(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    if (patientId) {
      loadPatient();
    }

    return () => {
      cancelled = true;
    };
  }, [patientId]);

  // Deep link do sino: /dashboard/patients/:id#evolucao-artifacts
  useEffect(() => {
    if (isLoading || !patient) return;
    if (typeof window === "undefined") return;
    if (window.location.hash !== "#evolucao-artifacts") return;
    const timer = window.setTimeout(() => {
      document
        .getElementById("evolucao-artifacts")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isLoading, patient]);

  // Formatar data
  const formatDate = (date: Date | null) => {
    if (!date) return "—";
    return new Date(date).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  // Formatar hora
  const formatTime = (date: Date) => {
    return new Date(date).toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Atualizar resumo manualmente
  const handleRefreshSummary = async () => {
    if (!patient) return;
    
    setIsRefreshingSummary(true);
    try {
      const result = await updatePatientSummary(patient.id);
      
      if (result.success) {
        // Recarregar dados do paciente
        const refreshResult = await getPatientDetails(patientId);
        if (refreshResult.success && refreshResult.patient) {
          setPatient(refreshResult.patient);
          toast.success("Resumo clínico atualizado!");
        }
      } else {
        toast.error(result.error || "Erro ao atualizar resumo");
      }
    } catch (error) {
      console.error("Erro ao atualizar resumo:", error);
      toast.error("Erro ao atualizar resumo");
    } finally {
      setIsRefreshingSummary(false);
    }
  };

  const handleEvolutionCorrected = async () => {
    setEditingEvolution(null);
    await reloadPatientDetails();
    toast.success("Evolução corrigida", {
      description: "Atualize o resumo clínico para refletir a correção.",
      action: {
        label: "Atualizar resumo",
        onClick: () => void handleRefreshSummary(),
      },
    });
  };

  // Deletar evolução
  const handleDeleteEvolution = async () => {
    if (!deleteConfirm.evolutionId) return;
    
    setIsDeleting(true);
    try {
      const result = await deleteEvolution(deleteConfirm.evolutionId);
      
      if (!result.success) {
        toast.error(result.error || "Erro ao deletar evolução");
        return;
      }

      // Remover da lista local
      if (patient) {
        setPatient({
          ...patient,
          evolutions: patient.evolutions.filter(e => e.id !== deleteConfirm.evolutionId),
          evolutionCount: patient.evolutionCount - 1,
        });
      }
      toast.success("Evolução deletada com sucesso");
      setDeleteConfirm({ show: false, evolutionId: "" });
    } catch (error) {
      console.error("Erro ao deletar:", error);
      toast.error("Erro ao deletar evolução");
    } finally {
      setIsDeleting(false);
    }
  };

  const openCadastroEditor = () => {
    setCadastroEditorOpen(true);
  };

  useEffect(() => {
    if (!cadastroEditorOpen) return;
    const timer = window.setTimeout(() => {
      document
        .getElementById("patient-cadastro")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
    return () => window.clearTimeout(timer);
  }, [cadastroEditorOpen]);

  const handleDownloadEvolution = async (
    evolutionId: string,
    source: "NATIVE" | "IMPORTED" = "NATIVE",
  ) => {
    // Download direto no dispositivo: dispara a navegação para a rota que
    // responde com `Content-Disposition: attachment` (não abre o visualizador).
    // O nome do arquivo é definido no servidor.
    setDownloadingEvolutionId(evolutionId);
    try {
      triggerEvolutionPdfDownload(`/evolutions/${encodeURIComponent(evolutionId)}/pdf`);
      // Importadas ainda sem ficheiro: geradas sob demanda pela própria rota;
      // aqui só atualizamos o registo local para refletir o estado.
      if (source === "IMPORTED") {
        const result = await downloadPatientEvolutionPdf(evolutionId);
        if (result.success && result.pdfUrl) {
          setPatient((prev) =>
            prev
              ? {
                  ...prev,
                  evolutions: prev.evolutions.map((item) =>
                    item.id === evolutionId ? { ...item, pdfUrl: result.pdfUrl ?? item.pdfUrl } : item,
                  ),
                }
              : prev,
          );
        }
      }
    } catch (error) {
      console.error(error);
      toast.error("Erro ao baixar a evolução.");
    } finally {
      setDownloadingEvolutionId(null);
    }
  };

  // Preparar dados para gráfico de métricas (se houver EVA)
  const getMetricsChartData = () => {
    if (!patient?.metrics?.eva || !Array.isArray(patient.metrics.eva)) {
      return null;
    }
    
    return patient.metrics.eva.map((value, index) => ({
      sessao: `Sessão ${index + 1}`,
      valor: value,
    }));
  };

  const metricsChartData = getMetricsChartData();
  const evaWrapRef = useRef<HTMLDivElement>(null);
  const [evaChartW, setEvaChartW] = useState(0);
  const evaDataLen = metricsChartData?.length ?? 0;

  useLayoutEffect(() => {
    if (!metricsChartData || evaDataLen <= 1) {
      setEvaChartW(0);
      return;
    }
    const el = evaWrapRef.current;
    if (!el) return;
    const apply = (w: number) => {
      const safe = Math.max(280, Math.floor(w));
      setEvaChartW(safe);
    };
    apply(el.getBoundingClientRect().width);
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      apply(cr?.width ?? 0);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [evaDataLen, patient?.id]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="text-muted-foreground">Carregando paciente...</p>
        </div>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">Paciente não encontrado</p>
          <Link href="/dashboard/patients">
            <Button>Voltar para Pacientes</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PatientEvolutionPdfAutoDownload />
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        {/* Header — mobile: coluna cheia; md+: linha com ações à direita */}
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-start md:justify-between md:gap-6">
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="break-words text-2xl font-bold text-foreground sm:text-3xl">
              {patient.name}
            </h1>
            {patient.diagnosis && (
              <p className="mt-1 flex items-start gap-2 text-muted-foreground">
                <span className="mt-1.5 shrink-0 text-clinical">•</span>
                <span className="min-w-0 flex-1 text-pretty leading-snug">{patient.diagnosis}</span>
              </p>
            )}
            {(patient.age || patient.dateOfBirth) && (
              <p className="text-sm text-muted-foreground">
                {patient.dateOfBirth
                  ? `${patient.age ?? ""}${patient.age ? " · " : ""}nasc. ${patient.dateOfBirth.split("-").reverse().join("/")}`
                  : /\b(ano|anos)\b/i.test((patient.age ?? "").trim())
                    ? patient.age!.trim()
                    : `${patient.age!.trim()} anos`}
              </p>
            )}
            {(patient.phone ||
              patient.fatherName ||
              patient.motherName ||
              patient.companionName ||
              patient.companionPhone) && (
              <div className="mt-2 space-y-0.5 text-sm text-muted-foreground">
                {patient.phone ? <p>Tel.: {patient.phone}</p> : null}
                {patient.fatherName ? <p>Pai: {patient.fatherName}</p> : null}
                {patient.motherName ? <p>Mãe: {patient.motherName}</p> : null}
                {patient.companionName || patient.companionPhone ? (
                  <p>
                    Contato:{" "}
                    {[patient.companionName, patient.companionPhone].filter(Boolean).join(" · ")}
                  </p>
                ) : null}
              </div>
            )}
            <PatientAgendaColorPicker
              patientId={patient.id}
              agendaColor={patient.agendaColor}
              resolvedAgendaColor={patient.resolvedAgendaColor}
              onUpdated={(resolved, stored) =>
                setPatient((prev) =>
                  prev
                    ? { ...prev, agendaColor: stored, resolvedAgendaColor: resolved }
                    : prev,
                )
              }
            />
          </div>

          <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap md:w-auto md:max-w-md md:shrink-0">
            <Link
              className="block w-full min-w-0 sm:w-auto sm:min-w-[11rem]"
              href={`/dashboard/new-evolution?patientId=${encodeURIComponent(patient.id)}`}
            >
              <Button className="h-auto w-full gap-2 whitespace-normal px-3 py-2.5 text-left text-sm font-semibold leading-tight sm:text-center">
                <Plus className="h-4 w-4 shrink-0" />
                Nova Evolução
              </Button>
            </Link>
            {patient.evolutionCount > 0 ? (
              <Link
                className="block w-full min-w-0 sm:w-auto sm:min-w-[11rem]"
                href={`/dashboard/new-evolution?patientId=${encodeURIComponent(patient.id)}&copyLast=1`}
              >
                <Button
                  className="h-auto w-full gap-2 whitespace-normal bg-primary px-3 py-2.5 text-left text-sm font-semibold leading-tight hover:bg-primary/90 sm:text-center"
                >
                  <Copy className="h-4 w-4 shrink-0" />
                  Continuar da última
                </Button>
              </Link>
            ) : null}
          {patient.evolutionCount > 0 ? (
            <Link
              className="block w-full min-w-0 sm:w-auto sm:min-w-[11rem]"
              href={`/dashboard/clinical-chat?patientId=${encodeURIComponent(patient.id)}`}
            >
              <Button className="h-auto w-full gap-2 whitespace-normal bg-success px-3 py-2.5 text-left text-sm font-semibold leading-tight hover:bg-success/90 sm:text-center">
                <Bot className="h-4 w-4 shrink-0" />
                <EsterBrandName
                  as="span"
                  className="border-success-foreground/50 text-inherit hover:border-success-foreground"
                />
              </Button>
            </Link>
          ) : null}
            <Link
              className="block w-full min-w-0 sm:w-auto sm:min-w-[11rem]"
              href={`/dashboard/generate-document?patientId=${encodeURIComponent(patient.id)}`}
            >
              <Button className="h-auto w-full gap-2 whitespace-normal bg-clinical px-3 py-2.5 text-left text-sm font-semibold leading-tight hover:bg-clinical/90 sm:text-center">
                <FileText className="h-4 w-4 shrink-0" />
                Gerar Documento
              </Button>
            </Link>
            <Button
              type="button"
              variant="outline"
              className="h-auto w-full gap-2 whitespace-normal px-3 py-2.5 text-left text-sm font-semibold leading-tight sm:w-auto sm:min-w-[11rem] sm:text-center"
              onClick={openCadastroEditor}
            >
              <Pencil className="h-4 w-4 shrink-0" />
              Editar cadastro
            </Button>
            <PatientFichaHistoryImportButton
              onClick={() => {
                setActiveTab("history");
                setHistoryImportOpen(true);
              }}
            />
          </div>
        </div>

        {cadastroEditorOpen ? (
          <div id="patient-cadastro" className="mb-8 scroll-mt-24">
            <PatientProfileEditPanel
              key={patient.id}
              patientId={patient.id}
              name={patient.name}
              age={patient.age}
              dateOfBirth={patient.dateOfBirth}
              diagnosis={patient.diagnosis}
              history={patient.history}
              phone={patient.phone}
              fatherName={patient.fatherName}
              motherName={patient.motherName}
              companionName={patient.companionName}
              companionPhone={patient.companionPhone}
              onSaved={(next) => {
                setPatient((prev) =>
                  prev
                    ? {
                        ...prev,
                        name: next.name,
                        age: next.age,
                        dateOfBirth: next.dateOfBirth,
                        diagnosis: next.diagnosis,
                        history: next.history,
                        phone: next.phone,
                        fatherName: next.fatherName,
                        motherName: next.motherName,
                        companionName: next.companionName,
                        companionPhone: next.companionPhone,
                      }
                    : prev,
                );
                setCadastroEditorOpen(false);
                setActiveTab("history");
              }}
            />
          </div>
        ) : null}

        {/* Cards de Estatísticas */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <Card className="bg-card border-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Total de Evoluções</p>
                  <p className="text-2xl font-bold text-foreground">{patient.evolutionCount}</p>
                </div>
                <FileText className="h-6 w-6 text-primary" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Última Evolução</p>
                  <p className="text-lg font-bold text-foreground">{formatDate(patient.lastVisit)}</p>
                </div>
                <Calendar className="h-6 w-6 text-success" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Primeiro Registro</p>
                  <p className="text-lg font-bold text-foreground">{formatDate(patient.createdAt)}</p>
                </div>
                <Clock className="h-6 w-6 text-success" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground">Status</p>
                  <Badge className="bg-success/20 text-success border-success/30 mt-1">
                    Ativo
                  </Badge>
                </div>
                <Activity className="h-6 w-6 text-success" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="mb-8">
          <PatientShareToggle patientId={patient.id} />
        </div>

        <PatientEvolutionArtifacts
          patientName={patient.name}
          professionalActions={patient.latestProfessionalActions}
          patientHandout={patient.latestPatientHandout}
          medicationsAndSupplements={patient.latestMedicationsAndSupplements}
          patientId={patient.id}
          latestEvolutionId={patient.latestEvolutionIdForArtifacts}
          onPersistedChange={reloadPatientDetails}
        />

        {clinicalReviewOpen ? (
          <PatientClinicalReviewEditor
            patientId={patient.id}
            summary={patient.clinicalSummary}
            bullets={patient.clinicalCaseHighlights}
            onCancel={() => setClinicalReviewOpen(false)}
            onSaved={({ summary, caseHighlights }) => {
              setPatient((prev) =>
                prev
                  ? {
                      ...prev,
                      clinicalSummary: summary || null,
                      clinicalCaseHighlights: caseHighlights.length > 0 ? caseHighlights : null,
                    }
                  : prev,
              );
              setClinicalReviewOpen(false);
            }}
          />
        ) : (
          <>
            <PatientClinicalCaseHighlights
              bullets={patient.clinicalCaseHighlights}
              onEdit={() => setClinicalReviewOpen(true)}
            />

            {/* Resumo Clínico (Destaque) */}
            <Card className="clinical-grouped mb-8 border-clinical/30 bg-clinical/5 dark:bg-clinical/10">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Stethoscope className="h-5 w-5 text-clinical" />
                    Resumo Clínico Atualizado
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setClinicalReviewOpen(true)}
                      disabled={isRefreshingSummary}
                      className="min-h-[2.75rem] text-clinical hover:bg-clinical/10"
                      title="Corrigir resumo e tópicos"
                    >
                      <Pencil className="h-4 w-4 mr-2" />
                      Corrigir
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleRefreshSummary}
                      disabled={isRefreshingSummary}
                      className="min-h-[2.75rem] border-clinical/50 text-clinical hover:bg-clinical/10"
                    >
                      {isRefreshingSummary ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <RefreshCw className="h-4 w-4 mr-2" />
                          Atualizar
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="px-4 pb-6 pt-0 sm:px-6">
                <p className="text-pretty break-words text-base leading-relaxed text-foreground/90 dark:text-foreground sm:text-lg">
                  {patient.clinicalSummary || "Nenhum resumo clínico gerado ainda. Clique em 'Atualizar' para gerar ou crie novas evoluções."}
                </p>
              </CardContent>
            </Card>
          </>
        )}

        {/* Tabs: Histórico x Evolução Visual x Exames/Documentos */}
        <div className="clinical-grouped-inset mb-4 flex flex-wrap items-center gap-2 p-1.5">
          <button
            type="button"
            onClick={() => setActiveTab("cadastro")}
            className={`min-h-[2.75rem] rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "cadastro"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-transparent bg-transparent text-muted-foreground hover:bg-muted"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="h-4 w-4" />
              Cadastro
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`min-h-[2.75rem] rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "history"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-transparent bg-transparent text-muted-foreground hover:bg-muted"
            }`}
          >
            Histórico
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("visual")}
            className={`min-h-[2.75rem] rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "visual"
                ? "border-success bg-success text-success-foreground"
                : "border-transparent bg-transparent text-muted-foreground hover:bg-muted"
            }`}
          >
            Evolução Visual
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("exams")}
            className={`min-h-[2.75rem] rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "exams"
                ? "border-clinical bg-clinical text-clinical-foreground"
                : "border-transparent bg-transparent text-muted-foreground hover:bg-muted"
            }`}
          >
            Exames / Documentos
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("services")}
            className={`min-h-[2.75rem] rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "services"
                ? "border-clinical bg-clinical text-clinical-foreground"
                : "border-transparent bg-transparent text-muted-foreground hover:bg-muted"
            }`}
          >
            Serviços / Fiscal
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("mapa")}
            className={`min-h-[2.75rem] rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === "mapa"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-transparent bg-transparent text-muted-foreground hover:bg-muted"
            }`}
          >
            Informações do mapa
          </button>
        </div>

        <div className="clinical-grouped mb-8 overflow-hidden p-4 sm:p-6">
        {activeTab === "cadastro" ? (
          <p className="text-sm text-muted-foreground">
            Para alterar nome, idade e histórico, clique em <strong>Editar cadastro</strong> no
            topo da ficha.
          </p>
        ) : activeTab === "services" ? (
          <div className="space-y-6">
            <PatientFiscalPanel patientId={patient.id} />
            <PatientServicesPanel
              patientId={patient.id}
              patientName={patient.name}
              highlightSessionId={highlightSessionId}
            />
          </div>
        ) : activeTab === "mapa" ? (
          <PatientSharedUpdatesPanel patientId={patient.id} />
        ) : activeTab === "exams" ? (
          <PatientExamFolder
            patientId={patient.id}
            tabAllowed={examTabAllowed}
            canUploadManual={examUploadAllowed}
            isFreePlan={userPlan === "BASICO"}
          />
        ) : activeTab === "visual" ? (
          <VisualProgress
            patientId={patient.id}
            patientName={patient.name}
            canShare={isStarterPlus}
            canGenerateFromText={isStarterPlus}
            canAnalyzeExamFile={examUploadAllowed}
          />
        ) : (
          <>
            <PatientHealthJournalPanel patientId={patient.id} />
            {/* Gráfico de Métricas (se houver dados) */}
            {metricsChartData && metricsChartData.length > 1 && (
              <Card className="bg-card border-border mb-8">
                <CardHeader>
                  <CardTitle className="text-foreground flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-clinical" />
                    Evolução da Dor (EVA)
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div
                    ref={evaWrapRef}
                    className="h-64 w-full min-w-0 shrink-0"
                  >
                    {evaChartW > 0 ? (
                      <LineChart
                        width={evaChartW}
                        height={256}
                        data={metricsChartData}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke={chartColors.grid}
                        />
                        <XAxis
                          dataKey="sessao"
                          stroke={chartColors.axisStroke}
                          tick={{ fill: chartColors.tickFill, fontSize: 12 }}
                        />
                        <YAxis
                          domain={[0, 10]}
                          stroke={chartColors.axisStroke}
                          tick={{ fill: chartColors.tickFill, fontSize: 12 }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: chartColors.tooltipBg,
                            border: `1px solid ${chartColors.tooltipBorder}`,
                            borderRadius: "8px",
                            color: chartColors.tooltipText,
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="valor"
                          stroke={chartColors.clinical}
                          strokeWidth={2}
                          dot={{ fill: chartColors.clinical, strokeWidth: 2 }}
                          name="EVA"
                        />
                      </LineChart>
                    ) : (
                      <div
                        className="h-full w-full animate-pulse rounded-md bg-muted/60 dark:bg-muted/40"
                        aria-hidden
                      />
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            <PatientFichaHistoryImport
              patientId={patient.id}
              patientName={patient.name}
              userPlan={userPlan}
              enabled={historyImportOpen}
              onEnabledChange={setHistoryImportOpen}
              onAttached={() => {
                void reloadPatientDetails();
              }}
            />

            {/* Histórico de Evoluções (Timeline) */}
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  Histórico de Evoluções
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  Ordenado da mais recente para a mais antiga
                </p>
              </CardHeader>
              <CardContent>
                {patient.evolutions.length === 0 ? (
                  <div className="text-center py-12">
                    <FileText className="h-12 w-12 mx-auto text-muted-foreground dark:text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">Nenhuma evolução registrada</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {patient.evolutions.map((evolution, index) => (
                      <div 
                        key={evolution.id}
                        className="relative pl-6 pb-4 border-l-2 border-border last:border-l-0"
                      >
                        {/* Dot na timeline */}
                        <div className="absolute left-[-9px] top-0 w-4 h-4 rounded-full bg-muted dark:bg-muted border-2 border-primary" />
                        
                        {/* Card da evolução */}
                        <div className="ml-2 rounded-lg bg-muted p-3 sm:p-4 dark:bg-muted/50">
                          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                                <Calendar className="h-4 w-4 shrink-0 text-muted-foreground" />
                                <span className="font-medium text-foreground/90">
                                  {formatDate(evolution.date)}
                                </span>
                                <span className="text-muted-foreground">
                                  @ {formatTime(evolution.date)}
                                </span>
                              </div>
                              {index === 0 && (
                                <Badge className="border-success/30 bg-success/20 text-xs text-success">
                                  Mais recente
                                </Badge>
                              )}
                              {evolution.appointmentSlotLabel && (
                                <Badge
                                  variant="outline"
                                  className="text-xs border-primary/30 text-primary"
                                  title="Vinculada à agenda"
                                >
                                  Agenda · {evolution.appointmentSlotLabel}
                                </Badge>
                              )}
                              {evolution.source === "IMPORTED" && (
                                <Badge
                                  variant="outline"
                                  className="text-xs border-border text-muted-foreground"
                                  title="Importada de outra plataforma"
                                >
                                  Importada
                                  {evolution.importedFrom
                                    ? ` · ${evolution.importedFrom === "NURA" ? "Nura" : evolution.importedFrom === "ZENFYSIO" ? "Zenfysio" : "Outra"}`
                                    : ""}
                                </Badge>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDownloadEvolution(
                                    evolution.id,
                                    evolution.source,
                                  )
                                }
                                disabled={downloadingEvolutionId === evolution.id}
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary/20 px-2.5 py-1.5 text-sm text-primary transition-colors hover:bg-primary/30 disabled:opacity-60"
                              >
                                {downloadingEvolutionId === evolution.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Download className="h-3.5 w-3.5" />
                                )}
                                Baixar
                              </button>
                              <ShareButton
                                title={`Evolução - ${patient?.name || "Paciente"} - ${formatDate(evolution.date)}`}
                                url={evolution.pdfUrl || (typeof window !== "undefined" ? window.location.href : "")}
                                text={evolution.content?.slice(0, 200) || undefined}
                                hidden={!isStarterPlus}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingEvolution({
                                    id: evolution.id,
                                    dateLabel: formatDate(evolution.date),
                                  })
                                }
                                className="shrink-0 rounded-lg bg-muted p-1.5 text-muted-foreground transition-colors hover:bg-primary/20 hover:text-primary dark:bg-muted/50 dark:text-muted-foreground"
                                title="Corrigir evolução"
                                aria-label="Corrigir evolução"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => setDeleteConfirm({ show: true, evolutionId: evolution.id })}
                                className="shrink-0 rounded-lg bg-muted p-1.5 text-muted-foreground transition-colors hover:bg-destructive/20 hover:text-destructive dark:bg-muted/50 dark:text-muted-foreground"
                                title="Deletar evolução"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                          
                          {/* Preview do conteúdo */}
                          <p className="text-muted-foreground text-sm line-clamp-3 leading-relaxed">
                            {evolution.content?.slice(0, 300) || "Sem conteúdo disponível"}
                            {(evolution.content?.length || 0) > 300 && "..."}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}

        </div>

        {editingEvolution && (
          <EvolutionClinicalTextEditor
            evolutionId={editingEvolution.id}
            dateLabel={editingEvolution.dateLabel}
            onClose={() => setEditingEvolution(null)}
            onSaved={() => void handleEvolutionCorrected()}
          />
        )}

        {/* Modal de Confirmação de Deletar */}
        {deleteConfirm.show && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
            <Card className="bg-card border-border max-w-md w-full">
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <Trash2 className="h-5 w-5 text-destructive" />
                  Apagar Evolução
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-muted-foreground dark:text-muted-foreground">
                  Deseja apagar o registro dessa evolução?
                </p>
                <div className="flex gap-3 pt-2">
                  <Button
                    onClick={() => setDeleteConfirm({ show: false, evolutionId: "" })}
                    className="flex-1 bg-primary hover:bg-primary/90"
                    disabled={isDeleting}
                  >
                    Não
                  </Button>
                  <Button
                    onClick={handleDeleteEvolution}
                    disabled={isDeleting}
                    className="flex-1 bg-destructive hover:bg-destructive/90"
                  >
                    {isDeleting ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Apagando...
                      </>
                    ) : (
                      "Sim"
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
