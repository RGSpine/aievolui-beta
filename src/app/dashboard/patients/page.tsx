"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  Search,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getMyPatients, deletePatient, type PatientWithLastEvolution } from "@/app/actions/patient";
import { ESTER_AGENT_NAME } from "@/lib/clinical-chat/ester-branding";
import {
  CARD_ENTITY_HEADER_ROW_CLASS,
  CARD_ENTITY_NAME_CLASS,
  CARD_ENTITY_TEXT_COLUMN_CLASS,
} from "@/lib/card-entity-name";

type SortOption = 'alphabetical' | 'oldest' | 'newest';

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

export default function PatientsPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [patients, setPatients] = useState<PatientWithLastEvolution[]>([]);
  const [sortOption, setSortOption] = useState<SortOption>('newest');
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ show: boolean; patientId: string; patientName: string }>({
    show: false,
    patientId: "",
    patientName: "",
  });
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadPatients = async () => {
      setIsLoading(true);
      try {
        const result = await getMyPatients();
        if (cancelled) return;

        if (!result.success) {
          toast.error(result.error || "Erro ao carregar pacientes");
          return;
        }

        setPatients(result.patients || []);
      } catch (error) {
        if (cancelled) return;
        console.error("Erro ao carregar pacientes:", error);
        toast.error("Erro ao carregar pacientes");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadPatients();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(target)
      ) {
        setShowSearchDropdown(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const searchMatches = useMemo(() => {
    const q = normalizeSearchText(searchQuery.trim());
    if (!q) return [];
    return patients
      .filter((p) => normalizeSearchText(p.name).includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .slice(0, 10);
  }, [patients, searchQuery]);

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
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="text-muted-foreground">Carregando pacientes...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="container mx-auto px-4 py-8">
        {/* Header — mobile: texto em largura total, botão abaixo */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground sm:gap-3 sm:text-3xl">
              <Users className="h-7 w-7 shrink-0 text-primary sm:h-8 sm:w-8" aria-hidden />
              <span className="min-w-0">Meus Pacientes</span>
            </h1>
            <p className="mt-2 text-pretty text-muted-foreground">
              Visualize e gerencie as evoluções dos seus pacientes
            </p>
          </div>
          <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row">
            <Link href="/dashboard/new-evolution" className="w-full sm:w-auto">
              <Button className="w-full gap-2 bg-primary hover:bg-primary/90 sm:w-auto">
                <Plus className="h-4 w-4 shrink-0" aria-hidden />
                Novo Paciente
              </Button>
            </Link>
            <Button asChild className="w-full gap-2 bg-success hover:bg-success/90 sm:w-auto">
              <Link href="/dashboard/clinical-chat">
                <Bot className="h-4 w-4 shrink-0" aria-hidden />
                <span className="font-semibold">{ESTER_AGENT_NAME}</span>
              </Link>
            </Button>
          </div>
        </div>

        {/* Estatísticas */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <Card className="bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total de Pacientes
              </CardTitle>
              <Users className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">
                {patients.length}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total de Evoluções
              </CardTitle>
              <FileText className="h-5 w-5 text-success" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">
                {patients.reduce((acc, p) => acc + p.evolutionCount, 0)}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Última Atividade
              </CardTitle>
              <Calendar className="h-5 w-5 text-success" />
            </CardHeader>
            <CardContent>
              <div className="text-lg font-bold text-foreground">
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

        {/* Busca por nome + organização */}
        {patients.length > 0 && (
          <div className="mb-4 flex flex-col items-stretch justify-end gap-3 sm:flex-row sm:items-center">
            <div ref={searchContainerRef} className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-primary"
                aria-hidden
              />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSearchDropdown(true);
                  setShowSortMenu(false);
                }}
                onFocus={() => {
                  if (searchQuery.trim()) setShowSearchDropdown(true);
                  setShowSortMenu(false);
                }}
                placeholder="Buscar paciente…"
                aria-label="Buscar paciente pelo nome"
                aria-expanded={showSearchDropdown && searchQuery.trim().length > 0}
                aria-controls="patient-search-results"
                autoComplete="off"
                className="h-10 border-border bg-card pl-9 shadow-sm"
              />

              {showSearchDropdown && searchQuery.trim().length > 0 && (
                <div
                  id="patient-search-results"
                  role="listbox"
                  className="absolute left-0 right-0 z-20 mt-2 max-h-64 overflow-y-auto rounded-lg border border-border bg-card shadow-lg"
                >
                  {searchMatches.length === 0 ? (
                    <p className="px-4 py-3 text-sm text-muted-foreground">
                      Nenhum paciente encontrado
                    </p>
                  ) : (
                    <ul className="py-1">
                      {searchMatches.map((patient) => (
                        <li key={patient.id} role="option">
                          <button
                            type="button"
                            className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-foreground transition-colors hover:bg-muted"
                            onClick={() => {
                              setShowSearchDropdown(false);
                              setSearchQuery("");
                              router.push(`/dashboard/patients/${patient.id}`);
                            }}
                          >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-primary">
                              {patient.name.charAt(0).toUpperCase()}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium">
                                {patient.name}
                              </span>
                              {patient.diagnosis ? (
                                <span className="block truncate text-xs text-muted-foreground">
                                  {patient.diagnosis}
                                </span>
                              ) : null}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="relative shrink-0">
              <Button
                onClick={() => {
                  setShowSortMenu(!showSortMenu);
                  setShowSearchDropdown(false);
                }}
                className="w-full gap-2 bg-primary hover:bg-primary/90 sm:w-auto"
              >
                <SortAsc className="h-4 w-4" />
                Organizar por: {sortLabels[sortOption]}
                <ChevronDown className={`h-4 w-4 transition-transform ${showSortMenu ? 'rotate-180' : ''}`} />
              </Button>
              
              {showSortMenu && (
                <div className="absolute left-0 right-0 z-20 mt-2 w-full rounded-lg border border-border bg-card shadow-lg sm:left-auto sm:right-0 sm:w-64">
                  <div className="py-1">
                    <button
                      onClick={() => { setSortOption('alphabetical'); setShowSortMenu(false); }}
                      className={`w-full text-left px-4 py-2 text-sm hover:bg-muted  transition-colors ${
                        sortOption === 'alphabetical' ? 'text-primary dark:text-primary bg-muted' : 'text-foreground/90'
                      }`}
                    >
                      Alfabética (A-Z)
                    </button>
                    <button
                      onClick={() => { setSortOption('newest'); setShowSortMenu(false); }}
                      className={`w-full text-left px-4 py-2 text-sm hover:bg-muted  transition-colors ${
                        sortOption === 'newest' ? 'text-primary dark:text-primary bg-muted' : 'text-foreground/90'
                      }`}
                    >
                      Mais novo para mais antigo
                    </button>
                    <button
                      onClick={() => { setSortOption('oldest'); setShowSortMenu(false); }}
                      className={`w-full text-left px-4 py-2 text-sm hover:bg-muted  transition-colors ${
                        sortOption === 'oldest' ? 'text-primary dark:text-primary bg-muted' : 'text-foreground/90'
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
          <Card className="bg-card border-border">
            <CardContent className="flex flex-col items-center justify-center py-16 gap-4">
              <FolderOpen className="h-16 w-16 text-muted-foreground" />
              <p className="text-muted-foreground text-lg">Nenhum paciente cadastrado ainda</p>
              <p className="text-muted-foreground text-sm">
                Crie sua primeira evolução para adicionar um paciente
              </p>
              <Link href="/dashboard/new-evolution">
                <Button className="bg-primary hover:bg-primary/90 gap-2 mt-4">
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
                className="bg-card border-border hover:border-primary/50 transition-all hover:shadow-lg hover:shadow-primary/10 relative"
              >
                <Link href={`/dashboard/patients/${patient.id}`} className="block cursor-pointer">
                  <CardHeader className="pb-2">
                    <div className={CARD_ENTITY_HEADER_ROW_CLASS}>
                      <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                        <span className="text-primary font-semibold text-lg">
                          {patient.name.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div className={CARD_ENTITY_TEXT_COLUMN_CLASS}>
                        <CardTitle
                          className={cn(
                            CARD_ENTITY_NAME_CLASS,
                            "text-base text-foreground",
                          )}
                        >
                          {patient.name}
                        </CardTitle>
                        {patient.diagnosis && (
                          <p className="text-xs text-muted-foreground line-clamp-1 break-words">
                            {patient.diagnosis}
                          </p>
                        )}
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-0 space-y-2 pb-12">
                    {/* Resumo Clínico (Prontuário Vivo) */}
                    <div className="p-2 bg-muted/50 rounded-lg border border-border/50">
                      <div className="flex items-center gap-1.5 mb-1">
                        <Stethoscope className="h-3 w-3 text-clinical" />
                        <span className="text-[10px] uppercase tracking-wider text-clinical dark:text-clinical font-medium">
                          Resumo Clínico
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-3 leading-relaxed">
                        {patient.clinicalSummary || "Paciente novo ou resumo ainda não gerado."}
                      </p>
                    </div>

                    {/* Datas de evolução e Badge */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3 w-3 text-success" />
                          <span className="text-muted-foreground">Início:</span>
                          <span className="text-muted-foreground">
                            {formatDate(patient.firstEvolutionDate)}
                          </span>
                        </div>
                        <Badge 
                          variant="secondary"
                          className="bg-muted text-foreground/90 border border-border text-[10px] px-1.5 py-0.5"
                        >
                          <FileText className="h-2.5 w-2.5 mr-1" />
                          {patient.evolutionCount}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs">
                        <Calendar className="h-3 w-3 text-primary" />
                        <span className="text-muted-foreground">Última:</span>
                        <span className="text-muted-foreground">
                          {formatDate(patient.lastEvolutionDate)}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Link>

                <Link
                  href={`/dashboard/patients/${patient.id}#evolucao-artifacts`}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-clinical/15 dark:bg-clinical/20 hover:bg-clinical/25 dark:hover:bg-clinical/30 text-clinical text-xs font-medium transition-colors border border-clinical/30 "
                  title="Ações do profissional e orientações ao paciente"
                >
                  <ListChecks className="h-3.5 w-3.5 shrink-0" />
                  Ações
                  {patient.pendingProfessionalActionsCount > 0 ? (
                    <Badge className="h-5 min-w-[1.25rem] px-1 text-[10px] bg-clinical border-0">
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
                  className="absolute bottom-3 right-3 p-2 rounded-lg bg-muted hover:bg-destructive/20 text-muted-foreground dark:text-muted-foreground hover:text-destructive transition-all"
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
            <Card className="bg-card border-border max-w-md w-full">
              <CardHeader>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <Trash2 className="h-5 w-5 text-destructive" />
                  Deletar Paciente
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-muted-foreground">
                  Tem certeza que quer deletar as evoluções de{" "}
                  <span className="font-semibold text-foreground">{deleteConfirm.patientName}</span>?
                </p>
                <p className="text-destructive text-sm">
                  Seus dados serão perdidos para sempre.
                </p>
                <div className="flex gap-3 pt-2">
                  <Button
                    onClick={() => setDeleteConfirm({ show: false, patientId: "", patientName: "" })}
                    className="flex-1 bg-primary hover:bg-primary/90"
                    disabled={isDeleting}
                  >
                    Não
                  </Button>
                  <Button
                    onClick={handleDeletePatient}
                    disabled={isDeleting}
                    className="flex-1 bg-destructive hover:bg-destructive/90"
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
