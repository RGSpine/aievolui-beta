"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { 
  ArrowLeft, 
  User,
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
  RefreshCw
} from "lucide-react";
import { PatientClinicalCaseHighlights } from "@/components/dashboard/PatientClinicalCaseHighlights";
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
import { useTheme } from "next-themes";
import { VisualProgress } from "@/components/dashboard/VisualProgress";
import { PatientEvolutionArtifacts } from "@/components/dashboard/PatientEvolutionArtifacts";
import { PatientExamFolder } from "@/components/dashboard/PatientExamFolder";
import { getPatientDocumentsAccess } from "@/app/actions/patient-exams";

export default function PatientDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const patientId = params.id as string;
  
  const [isLoading, setIsLoading] = useState(true);
  const [patient, setPatient] = useState<PatientDetails | null>(null);
  const [isRefreshingSummary, setIsRefreshingSummary] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{ show: boolean; evolutionId: string }>({
    show: false,
    evolutionId: "",
  });
  const [isDeleting, setIsDeleting] = useState(false);
  const [userPlan, setUserPlan] = useState<string>("FREE");
  const [examTabAllowed, setExamTabAllowed] = useState(false);
  const [examUploadAllowed, setExamUploadAllowed] = useState(false);
  const isStarterPlus = userPlan === "STARTER" || userPlan === "PRO";
  const [activeTab, setActiveTab] = useState<"history" | "visual" | "exams">(
    "history"
  );
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const chartColors = {
    grid: isDark ? "#334155" : "#e2e8f0",
    axisStroke: isDark ? "#64748b" : "#94a3b8",
    tickFill: isDark ? "#94a3b8" : "#475569",
    tooltipBg: isDark ? "#1e293b" : "#ffffff",
    tooltipBorder: isDark ? "#334155" : "#e2e8f0",
    tooltipText: isDark ? "#f1f5f9" : "#1e293b",
  };

  const reloadPatientDetails = useCallback(async () => {
    const result = await getPatientDetails(patientId);
    if (result.success && result.patient) {
      setPatient(result.patient);
    }
  }, [patientId]);

  // Carregar dados do paciente
  useEffect(() => {
    const loadPatient = async () => {
      try {
        const [result, planResult, examAccessResult] = await Promise.all([
          getPatientDetails(patientId),
          getCurrentPlan(),
          getPatientDocumentsAccess(),
        ]);

        if (planResult.success && planResult.plan) {
          setUserPlan(planResult.plan);
        }

        if (examAccessResult.success) {
          setExamTabAllowed(!!examAccessResult.tabAllowed);
          setExamUploadAllowed(!!examAccessResult.manualUploadAllowed);
        }

        if (!result.success || !result.patient) {
          toast.error(result.error || "Erro ao carregar paciente");
          return;
        }

        setPatient(result.patient);
      } catch (error) {
        console.error("Erro ao carregar paciente:", error);
        toast.error("Erro ao carregar paciente");
      } finally {
        setIsLoading(false);
      }
    };

    if (patientId) {
      loadPatient();
    }
  }, [patientId]);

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
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-blue-500" />
          <p className="text-slate-600 dark:text-slate-400">Carregando paciente...</p>
        </div>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <p className="text-slate-600 dark:text-slate-400 mb-4">Paciente não encontrado</p>
          <Link href="/dashboard/patients">
            <Button>Voltar para Pacientes</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="container mx-auto px-4 py-8 max-w-5xl">
        {/* Header */}
        <div className="flex items-start justify-between mb-8">
          <div>
            <button 
              onClick={() => router.back()}
              className="flex items-center gap-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors mb-4"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar
            </button>
            
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center">
                <User className="h-8 w-8 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{patient.name}</h1>
                {patient.diagnosis && (
                  <p className="text-slate-600 dark:text-slate-400 flex items-center gap-2 mt-1">
                    <span className="text-teal-400">•</span>
                    {patient.diagnosis}
                  </p>
                )}
                {patient.age && (
                  <p className="text-sm text-slate-500">{patient.age} anos</p>
                )}
              </div>
            </div>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            <Link href={`/dashboard/new-evolution?patient=${encodeURIComponent(patient.name)}${patient.age ? `&age=${encodeURIComponent(patient.age)}` : ''}${patient.diagnosis ? `&diagnosis=${encodeURIComponent(patient.diagnosis)}` : ''}`}>
              <Button className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white gap-2">
                <Plus className="h-4 w-4" />
                Nova Evolução
              </Button>
            </Link>
            <Link href={`/dashboard/generate-document?patientId=${encodeURIComponent(patient.id)}`}>
              <Button className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white gap-2">
                <FileText className="h-4 w-4" />
                Gerar documento
              </Button>
            </Link>
          </div>
        </div>

        {/* Cards de Estatísticas */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Total de Evoluções</p>
                  <p className="text-2xl font-bold text-slate-900 dark:text-white">{patient.evolutionCount}</p>
                </div>
                <FileText className="h-6 w-6 text-blue-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Última Evolução</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">{formatDate(patient.lastVisit)}</p>
                </div>
                <Calendar className="h-6 w-6 text-green-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Primeiro Registro</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-white">{formatDate(patient.createdAt)}</p>
                </div>
                <Clock className="h-6 w-6 text-orange-500" />
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Status</p>
                  <Badge className="bg-green-500/20 text-green-400 border-green-500/30 mt-1">
                    Ativo
                  </Badge>
                </div>
                <Activity className="h-6 w-6 text-purple-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <PatientEvolutionArtifacts
          patientName={patient.name}
          professionalActions={patient.latestProfessionalActions}
          patientHandout={patient.latestPatientHandout}
          patientId={patient.id}
          latestEvolutionId={patient.latestEvolutionIdForArtifacts}
          onPersistedChange={reloadPatientDetails}
        />

        <PatientClinicalCaseHighlights bullets={patient.clinicalCaseHighlights} />

        {/* Resumo Clínico (Destaque) */}
        <Card className="bg-gradient-to-r from-teal-500/5 to-cyan-500/5 dark:from-teal-500/10 dark:to-cyan-500/10 border-teal-500/30 mb-8">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Stethoscope className="h-5 w-5 text-teal-500" />
                Resumo Clínico Atualizado
              </CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={handleRefreshSummary}
                disabled={isRefreshingSummary}
                className="border-teal-500/50 text-teal-400 hover:bg-teal-500/10"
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
          </CardHeader>
          <CardContent>
            <p className="text-slate-700 dark:text-slate-200 text-lg leading-relaxed">
              {patient.clinicalSummary || "Nenhum resumo clínico gerado ainda. Clique em 'Atualizar' para gerar ou crie novas evoluções."}
            </p>
          </CardContent>
        </Card>

        {/* Tabs: Histórico x Evolução Visual x Exames/Documentos */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
              activeTab === "history"
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            Histórico
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("visual")}
            className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
              activeTab === "visual"
                ? "bg-violet-600 text-white border-violet-600"
                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            Evolução Visual
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("exams")}
            className={`px-4 py-2 rounded-full text-sm font-medium border transition-colors ${
              activeTab === "exams"
                ? "bg-amber-600 text-white border-amber-600"
                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            Exames / Documentos
          </button>
        </div>

        {activeTab === "exams" ? (
          <PatientExamFolder
            patientId={patient.id}
            tabAllowed={examTabAllowed}
            canUploadManual={examUploadAllowed}
            isFreePlan={userPlan === "FREE"}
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
            {/* Gráfico de Métricas (se houver dados) */}
            {metricsChartData && metricsChartData.length > 1 && (
              <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-8">
                <CardHeader>
                  <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-cyan-500" />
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
                          stroke="#14b8a6"
                          strokeWidth={2}
                          dot={{ fill: "#14b8a6", strokeWidth: 2 }}
                          name="EVA"
                        />
                      </LineChart>
                    ) : (
                      <div
                        className="h-full w-full animate-pulse rounded-md bg-slate-200/60 dark:bg-slate-700/40"
                        aria-hidden
                      />
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Histórico de Evoluções (Timeline) */}
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardHeader>
                <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <FileText className="h-5 w-5 text-blue-500" />
                  Histórico de Evoluções
                </CardTitle>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Ordenado da mais recente para a mais antiga
                </p>
              </CardHeader>
              <CardContent>
                {patient.evolutions.length === 0 ? (
                  <div className="text-center py-12">
                    <FileText className="h-12 w-12 mx-auto text-slate-400 dark:text-slate-600 mb-4" />
                    <p className="text-slate-600 dark:text-slate-400">Nenhuma evolução registrada</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {patient.evolutions.map((evolution, index) => (
                      <div 
                        key={evolution.id}
                        className="relative pl-6 pb-4 border-l-2 border-slate-200 dark:border-slate-700 last:border-l-0"
                      >
                        {/* Dot na timeline */}
                        <div className="absolute left-[-9px] top-0 w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-800 border-2 border-blue-500" />
                        
                        {/* Card da evolução */}
                        <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-4 ml-2">
                          <div className="flex items-center justify-between mb-3">
                            <div className="flex items-center gap-3">
                              <div className="flex items-center gap-2 text-sm">
                                <Calendar className="h-4 w-4 text-slate-500" />
                                <span className="text-slate-700 dark:text-slate-300 font-medium">
                                  {formatDate(evolution.date)}
                                </span>
                                <span className="text-slate-500">
                                  @ {formatTime(evolution.date)}
                                </span>
                              </div>
                              {index === 0 && (
                                <Badge className="bg-green-500/20 text-green-400 border-green-500/30 text-xs">
                                  Mais recente
                                </Badge>
                              )}
                            </div>
                            
                            <div className="flex items-center gap-2">
                              {evolution.pdfUrl && (
                                <a
                                  href={evolution.pdfUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500/20 text-blue-400 hover:bg-blue-500/30 transition-colors text-sm"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  Baixar
                                </a>
                              )}
                              <ShareButton
                                title={`Evolução - ${patient?.name || "Paciente"} - ${formatDate(evolution.date)}`}
                                url={evolution.pdfUrl || (typeof window !== "undefined" ? window.location.href : "")}
                                text={evolution.content?.slice(0, 200) || undefined}
                                hidden={!isStarterPlus}
                              />
                              <button
                                onClick={() => setDeleteConfirm({ show: true, evolutionId: evolution.id })}
                                className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700/50 hover:bg-red-500/20 text-slate-600 dark:text-slate-400 hover:text-red-400 transition-colors"
                                title="Deletar evolução"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                          
                          {/* Preview do conteúdo */}
                          <p className="text-slate-600 dark:text-slate-400 text-sm line-clamp-3 leading-relaxed">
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

        {/* Modal de Confirmação de Deletar */}
        {deleteConfirm.show && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 max-w-md w-full">
              <CardHeader>
                <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Trash2 className="h-5 w-5 text-red-500" />
                  Apagar Evolução
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-slate-600 dark:text-slate-300">
                  Deseja apagar o registro dessa evolução?
                </p>
                <div className="flex gap-3 pt-2">
                  <Button
                    onClick={() => setDeleteConfirm({ show: false, evolutionId: "" })}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
                    disabled={isDeleting}
                  >
                    Não
                  </Button>
                  <Button
                    onClick={handleDeleteEvolution}
                    disabled={isDeleting}
                    className="flex-1 bg-red-600 hover:bg-red-700 text-white"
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
