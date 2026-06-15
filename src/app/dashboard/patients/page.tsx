"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { 
  Users, 
  Calendar, 
  FileText, 
  Loader2,
  Plus,
  FolderOpen,
  SortAsc,
  ChevronDown,
  Trash2,
  Stethoscope,
  ListChecks,
  Bot,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getMyPlanLimits } from "@/app/actions/billing";
import { getMyPatients, deletePatient, type PatientWithLastEvolution } from "@/app/actions/patient";
import {
  CARD_ENTITY_HEADER_ROW_CLASS,
  CARD_ENTITY_NAME_CLASS,
  CARD_ENTITY_TEXT_COLUMN_CLASS,
} from "@/lib/card-entity-name";

type SortOption = 'alphabetical' | 'oldest' | 'newest';

export default function PatientsPage() {
  const [isLoading, setIsLoading] = useState(true);
  const [patients, setPatients] = useState<PatientWithLastEvolution[]>([]);
  const [sortOption, setSortOption] = useState<SortOption>('newest');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{ show: boolean; patientId: string; patientName: string }>({
    show: false,
    patientId: "",
    patientName: "",
  });
  const [isDeleting, setIsDeleting] = useState(false);
  const [canUseClinicalChat, setCanUseClinicalChat] = useState(false);

  useEffect(() => {
    void getMyPlanLimits().then((r) => {
      if (r.success) {
        setCanUseClinicalChat(r.canUsePatientClinicalChat === true);
      }
    });
  }, []);

  useEffect(() => {
    const loadPatients = async () => {
      try {
        const result = await getMyPatients();
        
        if (!result.success) {
          toast.error(result.error || "Erro ao carregar pacientes");
          return;
        }

        setPatients(result.patients || []);
      } catch (error) {
        console.error("Erro ao carregar pacientes:", error);
        toast.error("Erro ao carregar pacientes");
      } finally {
        setIsLoading(false);
      }
    };

    loadPatients();
  }, []);

  // Formatar data
  const formatDate = (date: Date | null) => {
    if (!date) return "Sem evoluções";
    return new Date(date).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  // Ordenar pacientes
  const sortedPatients = [...patients].sort((a, b) => {
    switch (sortOption) {
      case 'alphabetical':
        return a.name.localeCompare(b.name, 'pt-BR');
      case 'oldest':
        const dateA = a.lastEvolutionDate ? new Date(a.lastEvolutionDate).getTime() : 0;
        const dateB = b.lastEvolutionDate ? new Date(b.lastEvolutionDate).getTime() : 0;
        return dateA - dateB;
      case 'newest':
      default:
        const newestA = a.lastEvolutionDate ? new Date(a.lastEvolutionDate).getTime() : 0;
        const newestB = b.lastEvolutionDate ? new Date(b.lastEvolutionDate).getTime() : 0;
        return newestB - newestA;
    }
  });

  const sortLabels: Record<SortOption, string> = {
    alphabetical: 'Alfabética',
    oldest: 'Mais antigo para mais novo',
    newest: 'Mais novo para mais antigo',
  };

  // Função para deletar paciente
  const handleDeletePatient = async () => {
    if (!deleteConfirm.patientId) return;
    
    setIsDeleting(true);
    try {
      const result = await deletePatient(deleteConfirm.patientId);
      
      if (!result.success) {
        toast.error(result.error || "Erro ao deletar paciente");
        return;
      }

      // Remover da lista local
      setPatients(prev => prev.filter(p => p.id !== deleteConfirm.patientId));
      toast.success(`Paciente "${deleteConfirm.patientName}" deletado com sucesso`);
      setDeleteConfirm({ show: false, patientId: "", patientName: "" });
    } catch (error) {
      console.error("Erro ao deletar:", error);
      toast.error("Erro ao deletar paciente");
    } finally {
      setIsDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-blue-500" />
          <p className="text-slate-600 dark:text-slate-400">Carregando pacientes...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="container mx-auto px-4 py-8">
        {/* Header — mobile: texto em largura total, botão abaixo */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-slate-100 sm:gap-3 sm:text-3xl">
              <Users className="h-7 w-7 shrink-0 text-blue-500 sm:h-8 sm:w-8" aria-hidden />
              <span className="min-w-0">Meus Pacientes</span>
            </h1>
            <p className="mt-2 text-pretty text-slate-600 dark:text-slate-400">
              Visualize e gerencie as evoluções dos seus pacientes
            </p>
          </div>
          <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row">
            <Link href="/dashboard/new-evolution" className="w-full sm:w-auto">
              <Button className="w-full gap-2 bg-blue-600 text-white hover:bg-blue-700 sm:w-auto">
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
                Nova Evolução
              </Button>
            </Link>
            {canUseClinicalChat ? (
              <Link href="/dashboard/clinical-chat" className="w-full sm:w-auto">
                <Button className="w-full gap-2 bg-green-600 text-white hover:bg-green-700 sm:w-auto">
                  <Bot className="h-4 w-4 shrink-0" aria-hidden />
                  Chat clínico
                </Button>
              </Link>
            ) : null}
          </div>
        </div>

        {/* Estatísticas */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Total de Pacientes
              </CardTitle>
              <Users className="h-5 w-5 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                {patients.length}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Total de Evoluções
              </CardTitle>
              <FileText className="h-5 w-5 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                {patients.reduce((acc, p) => acc + p.evolutionCount, 0)}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Última Atividade
              </CardTitle>
              <Calendar className="h-5 w-5 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {(() => {
                  const allDates = patients
                    .map(p => p.lastEvolutionDate)
                    .filter((d): d is Date => d !== null)
                    .map(d => new Date(d).getTime());
                  if (allDates.length === 0) return "—";
                  return formatDate(new Date(Math.max(...allDates)));
                })()}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Botão de Organização */}
        {patients.length > 0 && (
          <div className="flex justify-end mb-4">
            <div className="relative">
              <Button
                onClick={() => setShowSortMenu(!showSortMenu)}
                className="bg-blue-600 hover:bg-blue-700 text-white gap-2"
              >
                <SortAsc className="h-4 w-4" />
                Organizar por: {sortLabels[sortOption]}
                <ChevronDown className={`h-4 w-4 transition-transform ${showSortMenu ? 'rotate-180' : ''}`} />
              </Button>
              
              {showSortMenu && (
                <div className="absolute right-0 mt-2 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg z-10">
                  <div className="py-1">
                    <button
                      onClick={() => { setSortOption('alphabetical'); setShowSortMenu(false); }}
                      className={`w-full text-left px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                        sortOption === 'alphabetical' ? 'text-blue-600 dark:text-blue-400 bg-slate-100 dark:bg-slate-800' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Alfabética (A-Z)
                    </button>
                    <button
                      onClick={() => { setSortOption('newest'); setShowSortMenu(false); }}
                      className={`w-full text-left px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                        sortOption === 'newest' ? 'text-blue-600 dark:text-blue-400 bg-slate-100 dark:bg-slate-800' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Mais novo para mais antigo
                    </button>
                    <button
                      onClick={() => { setSortOption('oldest'); setShowSortMenu(false); }}
                      className={`w-full text-left px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                        sortOption === 'oldest' ? 'text-blue-600 dark:text-blue-400 bg-slate-100 dark:bg-slate-800' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      Mais antigo para mais novo
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Grid de Pacientes */}
        {patients.length === 0 ? (
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="flex flex-col items-center justify-center py-16 gap-4">
              <FolderOpen className="h-16 w-16 text-slate-600" />
              <p className="text-slate-600 dark:text-slate-400 text-lg">Nenhum paciente cadastrado ainda</p>
              <p className="text-slate-500 text-sm">
                Crie sua primeira evolução para adicionar um paciente
              </p>
              <Link href="/dashboard/new-evolution">
                <Button className="bg-blue-600 hover:bg-blue-700 text-white gap-2 mt-4">
                  <Plus className="h-4 w-4" />
                  Criar Primeira Evolução
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {sortedPatients.map((patient) => (
              <Card 
                key={patient.id} 
                className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-500/50 transition-all hover:shadow-lg hover:shadow-blue-500/10 relative"
              >
                <Link href={`/dashboard/patients/${patient.id}`} className="block cursor-pointer">
                  <CardHeader className="pb-2">
                    <div className={CARD_ENTITY_HEADER_ROW_CLASS}>
                      <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center flex-shrink-0">
                        <span className="text-blue-400 font-semibold text-lg">
                          {patient.name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div className={CARD_ENTITY_TEXT_COLUMN_CLASS}>
                        <CardTitle
                          className={cn(
                            CARD_ENTITY_NAME_CLASS,
                            "text-base text-slate-900 dark:text-slate-100",
                          )}
                        >
                          {patient.name}
                        </CardTitle>
                        {patient.diagnosis && (
                          <p className="text-xs text-slate-500 line-clamp-1 break-words">
                            {patient.diagnosis}
                          </p>
                        )}
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-0 space-y-2 pb-12">
                    {/* Resumo Clínico (Prontuário Vivo) */}
                    <div className="p-2 bg-slate-100 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700/50">
                      <div className="flex items-center gap-1.5 mb-1">
                        <Stethoscope className="h-3 w-3 text-teal-500" />
                        <span className="text-[10px] uppercase tracking-wider text-teal-600 dark:text-teal-400 font-medium">
                          Resumo Clínico
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                        {patient.clinicalSummary || "Paciente novo ou resumo ainda não gerado."}
                      </p>
                    </div>

                    {/* Datas de evolução e Badge */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3 w-3 text-green-500" />
                          <span className="text-slate-500">Início:</span>
                          <span className="text-slate-600 dark:text-slate-300">
                            {formatDate(patient.firstEvolutionDate)}
                          </span>
                        </div>
                        <Badge 
                          variant="secondary"
                          className="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-[10px] px-1.5 py-0.5"
                        >
                          <FileText className="h-2.5 w-2.5 mr-1" />
                          {patient.evolutionCount}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs">
                        <Calendar className="h-3 w-3 text-blue-500" />
                        <span className="text-slate-500">Última:</span>
                        <span className="text-slate-600 dark:text-slate-300">
                          {formatDate(patient.lastEvolutionDate)}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Link>

                <Link
                  href={`/dashboard/patients/${patient.id}#evolucao-artifacts`}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-100 dark:bg-indigo-950/80 hover:bg-indigo-200 dark:hover:bg-indigo-900/80 text-indigo-800 dark:text-indigo-200 text-xs font-medium transition-colors border border-indigo-200/80 dark:border-indigo-800"
                  title="Ações do profissional e orientações ao paciente"
                >
                  <ListChecks className="h-3.5 w-3.5 shrink-0" />
                  Ações
                  {patient.pendingProfessionalActionsCount > 0 ? (
                    <Badge className="h-5 min-w-[1.25rem] px-1 text-[10px] bg-indigo-600 text-white border-0">
                      {patient.pendingProfessionalActionsCount}
                    </Badge>
                  ) : null}
                </Link>
                
                {/* Botão de deletar */}
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDeleteConfirm({ show: true, patientId: patient.id, patientName: patient.name });
                  }}
                  className="absolute bottom-3 right-3 p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-red-500/20 text-slate-600 dark:text-slate-500 hover:text-red-400 transition-all"
                  title="Deletar paciente"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </Card>
            ))}
          </div>
        )}

        {/* Modal de Confirmação de Deletar */}
        {deleteConfirm.show && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 max-w-md w-full">
              <CardHeader>
                <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Trash2 className="h-5 w-5 text-red-500" />
                  Deletar Paciente
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-slate-600 dark:text-slate-300">
                  Tem certeza que quer deletar as evoluções de{" "}
                  <span className="font-semibold text-slate-900 dark:text-white">{deleteConfirm.patientName}</span>?
                </p>
                <p className="text-red-400 text-sm">
                  Seus dados serão perdidos para sempre.
                </p>
                <div className="flex gap-3 pt-2">
                  <Button
                    onClick={() => setDeleteConfirm({ show: false, patientId: "", patientName: "" })}
                    className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
                    disabled={isDeleting}
                  >
                    Não
                  </Button>
                  <Button
                    onClick={handleDeletePatient}
                    disabled={isDeleting}
                    className="flex-1 bg-red-600 hover:bg-red-700 text-white"
                  >
                    {isDeleting ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Deletando...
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
