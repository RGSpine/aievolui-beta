"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { 
  ArrowLeft, 
  Calendar, 
  FileText, 
  Loader2,
  Download,
  User,
  Clock,
  FolderOpen,
  Trash2
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { getPatientEvolutions, deleteEvolution, type EvolutionSummary } from "@/app/actions/patient";

export default function PatientDetailPage() {
  const params = useParams();
  const patientId = params.id as string;
  
  const [isLoading, setIsLoading] = useState(true);
  const [patient, setPatient] = useState<{
    id: string;
    name: string;
    age: string | null;
    diagnosis: string | null;
  } | null>(null);
  const [evolutions, setEvolutions] = useState<EvolutionSummary[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      try {
        const result = await getPatientEvolutions(patientId);
        
        if (!result.success) {
          toast.error(result.error || "Erro ao carregar dados");
          return;
        }

        setPatient(result.patient || null);
        setEvolutions(result.evolutions || []);
      } catch (error) {
        console.error("Erro ao carregar dados:", error);
        toast.error("Erro ao carregar dados do paciente");
      } finally {
        setIsLoading(false);
      }
    };

    if (patientId) {
      loadData();
    }
  }, [patientId]);

  // Formatar data
  const formatDate = (date: Date) => {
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

  // Extrair resumo do conteúdo
  const getContentSummary = (content: string | null) => {
    if (!content) return "Sem conteúdo";
    const maxLength = 150;
    const clean = content.replace(/\n/g, ' ').trim();
    return clean.length > maxLength ? clean.slice(0, maxLength) + '...' : clean;
  };

  // Deletar evolução
  const handleDeleteEvolution = async (evolutionId: string) => {
    setIsDeleting(true);
    try {
      const result = await deleteEvolution(evolutionId);
      
      if (result.success) {
        setEvolutions(evolutions.filter(e => e.id !== evolutionId));
        toast.success("Evolução excluída com sucesso");
      } else {
        toast.error(result.error || "Erro ao excluir evolução");
      }
    } catch (error) {
      console.error("Erro ao excluir evolução:", error);
      toast.error("Erro ao excluir evolução");
    } finally {
      setIsDeleting(false);
      setDeleteConfirm(null);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-blue-500" />
          <p className="text-slate-400">Carregando evoluções...</p>
        </div>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <FolderOpen className="h-16 w-16 text-slate-600" />
          <p className="text-slate-400 text-lg">Paciente não encontrado</p>
          <Link href="/dashboard/patients">
            <Button className="bg-blue-600 hover:bg-blue-700 text-white gap-2">
              <ArrowLeft className="h-4 w-4" />
              Voltar para Pacientes
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <Link 
                href="/dashboard/patients"
                className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors"
              >
                <ArrowLeft className="h-5 w-5" />
              </Link>
              <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center">
                <User className="h-6 w-6 text-blue-400" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-slate-100">
                  {patient.name}
                </h1>
                <div className="flex items-center gap-3 text-sm text-slate-400">
                  {patient.age && <span>Idade: {patient.age}</span>}
                  {patient.diagnosis && <span>• {patient.diagnosis}</span>}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Estatísticas */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <Card className="bg-slate-900 border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-400">
                Total de Evoluções
              </CardTitle>
              <FileText className="h-5 w-5 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-100">
                {evolutions.length}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-slate-900 border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-400">
                Última Evolução
              </CardTitle>
              <Calendar className="h-5 w-5 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-lg font-bold text-slate-100">
                {evolutions.length > 0
                  ? formatDate(evolutions[0].date)
                  : "—"}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Lista de Evoluções */}
        <div className="mb-4">
          <h2 className="text-xl font-semibold text-slate-100 flex items-center gap-2">
            <FileText className="h-5 w-5 text-blue-500" />
            Histórico de Evoluções
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Ordenado da mais recente para a mais antiga
          </p>
        </div>

        {evolutions.length === 0 ? (
          <Card className="bg-slate-900 border-slate-800">
            <CardContent className="flex flex-col items-center justify-center py-12 gap-4">
              <FolderOpen className="h-12 w-12 text-slate-600" />
              <p className="text-slate-400">Nenhuma evolução registrada</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {evolutions.map((evolution, index) => (
              <Card 
                key={evolution.id} 
                className="bg-slate-900 border-slate-800 hover:border-blue-500/30 transition-all"
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    {/* Conteúdo */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="flex items-center gap-2 text-blue-400">
                          <Calendar className="h-4 w-4" />
                          <span className="font-medium">
                            {formatDate(evolution.date)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-slate-500 text-sm">
                          <Clock className="h-3 w-3" />
                          <span>{formatTime(evolution.date)}</span>
                        </div>
                        {index === 0 && (
                          <span className="px-2 py-0.5 bg-green-500/20 text-green-400 text-xs rounded-full">
                            Mais recente
                          </span>
                        )}
                      </div>
                      <p className="text-slate-400 text-sm line-clamp-2">
                        {getContentSummary(evolution.content)}
                      </p>
                    </div>

                    {/* Ações */}
                    <div className="flex-shrink-0 flex items-center gap-2">
                      {evolution.pdfUrl ? (
                        <a 
                          href={evolution.pdfUrl} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          download
                        >
                          <Button 
                            variant="outline" 
                            size="sm"
                            className="border-blue-500/30 text-blue-400 hover:text-blue-300 hover:bg-blue-500/10"
                          >
                            <Download className="h-4 w-4 mr-1" />
                            Baixar
                          </Button>
                        </a>
                      ) : (
                        <Button 
                          variant="outline" 
                          size="sm"
                          disabled
                          className="border-slate-700 text-slate-500"
                        >
                          Sem PDF
                        </Button>
                      )}
                      
                      {/* Botão Excluir */}
                      <Button 
                        variant="ghost" 
                        size="sm"
                        onClick={() => setDeleteConfirm(evolution.id)}
                        className="text-white hover:text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  
                  {/* Modal de Confirmação */}
                  {deleteConfirm === evolution.id && (
                    <div className="mt-4 p-4 bg-slate-800 rounded-lg border border-slate-700">
                      <p className="text-slate-200 mb-4">
                        Deseja apagar o registro dessa evolução?
                      </p>
                      <div className="flex gap-3 justify-end">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setDeleteConfirm(null)}
                          disabled={isDeleting}
                          className="border-slate-600 text-slate-300 hover:bg-slate-700"
                        >
                          Não
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => handleDeleteEvolution(evolution.id)}
                          disabled={isDeleting}
                          className="bg-red-600 hover:bg-red-700 text-white"
                        >
                          {isDeleting ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            "Sim"
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
