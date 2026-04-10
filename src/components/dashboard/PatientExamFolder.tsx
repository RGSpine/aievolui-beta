"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  FolderOpen,
  Loader2,
  Upload,
  ExternalLink,
  Trash2,
  FileText,
  ImageIcon,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  listPatientExams,
  uploadPatientExam,
  deletePatientExam,
  type PatientExamSummary,
} from "@/app/actions/patient-exams";

interface PatientExamFolderProps {
  patientId: string;
  /** Lista e eliminação: FREE+ (via server action) */
  tabAllowed: boolean;
  /** Upload manual “Enviar arquivo”: apenas PRO */
  canUploadManual: boolean;
}

function isImageMime(mime: string) {
  return mime.startsWith("image/");
}

export function PatientExamFolder({
  patientId,
  tabAllowed,
  canUploadManual,
}: PatientExamFolderProps) {
  const [exams, setExams] = useState<PatientExamSummary[]>([]);
  const [loading, setLoading] = useState(tabAllowed);
  const [uploading, setUploading] = useState(false);
  const [title, setTitle] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    if (!tabAllowed) return;
    setLoading(true);
    try {
      const result = await listPatientExams(patientId);
      if (!result.success) {
        toast.error(result.error || "Erro ao carregar exames");
        setExams([]);
        return;
      }
      setExams(result.exams ?? []);
    } finally {
      setLoading(false);
    }
  }, [tabAllowed, patientId]);

  useEffect(() => {
    if (tabAllowed) {
      void refresh();
    }
  }, [tabAllowed, refresh]);

  const handlePickFile = () => fileRef.current?.click();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !tabAllowed || !canUploadManual) return;

    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("patientId", patientId);
      fd.append("file", file);
      if (title.trim()) fd.append("title", title.trim());

      const result = await uploadPatientExam(fd);
      if (!result.success) {
        toast.error(result.error || "Falha no envio");
        return;
      }
      toast.success("Arquivo enviado");
      setTitle("");
      if (result.exam) {
        setExams((prev) => [result.exam!, ...prev]);
      } else {
        await refresh();
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      const result = await deletePatientExam(deleteId);
      if (!result.success) {
        toast.error(result.error || "Erro ao remover");
        return;
      }
      toast.success("Exame removido");
      setExams((prev) => prev.filter((x) => x.id !== deleteId));
      setDeleteId(null);
    } finally {
      setDeleting(false);
    }
  };

  if (!tabAllowed) {
    return (
      <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-8">
        <CardHeader className="pb-2">
          <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
            <FolderOpen className="h-5 w-5 text-amber-500" />
            Exames / Documentos
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Não foi possível carregar a pasta de documentos. Atualize a página ou volte a iniciar sessão.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-8">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
              <FolderOpen className="h-5 w-5 text-amber-500" />
              Exames / Documentos
              <Badge className="bg-teal-500/15 text-teal-800 dark:text-teal-300 border-teal-500/30 text-xs">
                Todos os planos
              </Badge>
            </CardTitle>
            {canUploadManual ? (
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  placeholder="Título opcional"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="max-w-[220px] bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700"
                  disabled={uploading}
                />
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  accept=".pdf,image/jpeg,image/png,image/webp,image/gif,application/pdf"
                  onChange={handleFileChange}
                />
                <Button
                  type="button"
                  onClick={handlePickFile}
                  disabled={uploading}
                  className="bg-amber-600 hover:bg-amber-700 text-white gap-2"
                >
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Enviar arquivo
                </Button>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                <Badge className="mr-2 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30">
                  PRO
                </Badge>
                Envio manual de ficheiros (PDF/imagem) está disponível no plano PRO. Documentos
                gerados por IA aparecem aqui em todos os planos.
              </p>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            PDF ou imagem, até 8 MB. Bucket{" "}
            <code className="text-[11px] bg-slate-100 dark:bg-slate-800 px-1 rounded">patient-exams</code>{" "}
            (leitura pública por URL, conforme README). Plano FREE: até 5 documentos gerados por IA por
            mês (UTC).
          </p>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-10 gap-2 text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin" />
              Carregando…
            </div>
          ) : exams.length === 0 ? (
            <div className="text-center py-10 text-slate-500 dark:text-slate-400 text-sm">
              Nenhum arquivo nesta pasta ainda.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {exams.map((exam) => (
                <div
                  key={exam.id}
                  className="group relative flex flex-col rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/40 overflow-hidden shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="relative aspect-square bg-slate-200 dark:bg-slate-900">
                    {isImageMime(exam.fileType) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={exam.fileUrl}
                        alt={exam.title || "Exame"}
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4">
                        <FileText className="h-12 w-12 text-slate-400" />
                        <span className="text-[10px] text-slate-500 uppercase tracking-wide">
                          PDF
                        </span>
                      </div>
                    )}
                    <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <a
                        href={exam.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg bg-slate-900/75 text-white hover:bg-slate-900"
                        title="Abrir"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => setDeleteId(exam.id)}
                        className="p-1.5 rounded-lg bg-slate-900/75 text-white hover:bg-red-600"
                        title="Remover"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="p-2.5 min-w-0 flex-1 flex flex-col gap-1">
                    <p className="text-xs font-medium text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
                      {exam.source === "AI_GENERATED" && (
                        <Badge className="mr-1 text-[9px] px-1 py-0 bg-violet-500/20 text-violet-800 dark:text-violet-300 border-violet-500/30">
                          IA
                        </Badge>
                      )}
                      {exam.title || (isImageMime(exam.fileType) ? "Imagem" : "Documento")}
                    </p>
                    <p className="text-[10px] text-slate-500 flex items-center gap-1">
                      {isImageMime(exam.fileType) ? (
                        <ImageIcon className="h-3 w-3 shrink-0" />
                      ) : (
                        <FileText className="h-3 w-3 shrink-0" />
                      )}
                      <span className="truncate">{exam.fileType}</span>
                      <span className="mx-0.5">·</span>
                      <span className="shrink-0">
                        {new Date(exam.createdAt).toLocaleDateString("pt-BR")}
                      </span>
                    </p>
                    {exam.aiSummary ? (
                      <div className="mt-1 pt-1.5 border-t border-slate-200 dark:border-slate-600">
                        <p className="text-[10px] font-medium text-violet-600 dark:text-violet-400 flex items-center gap-1 mb-0.5">
                          <Sparkles className="h-3 w-3" />
                          IA
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-3 whitespace-pre-wrap">
                          {exam.aiSummary}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {deleteId && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 max-w-md w-full">
            <CardHeader>
              <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Trash2 className="h-5 w-5 text-red-500" />
                Remover exame
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-slate-600 dark:text-slate-300 text-sm">
                O arquivo será apagado do armazenamento e o registro removido. Deseja continuar?
              </p>
              <div className="flex gap-3">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => setDeleteId(null)}
                  disabled={deleting}
                >
                  Cancelar
                </Button>
                <Button
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white"
                  onClick={() => void handleDelete()}
                  disabled={deleting}
                >
                  {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Remover"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
