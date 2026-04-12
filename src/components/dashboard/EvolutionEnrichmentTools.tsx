"use client";

import { useRef } from "react";
import { Mic, Square, Upload, Wand2, Loader2, FileText, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export interface EvolutionEnrichmentToolsProps {
  subtitle?: string;
  isAddingAudio: boolean;
  startAdditionalRecording: () => void;
  stopAdditionalRecording: () => void;
  isProcessingAdditional: boolean;
  isRevisingWithAI: boolean;
  additionalExamFiles: File[];
  handleAdditionalExamUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleRemoveAdditionalExam: (index: number) => void;
  processAdditionalExams: () => void;
  reviseWithAI: () => void;
  additionalRawTranscription: string;
  /** Incrementar após cada seleção válida — remonta o input (mobile/iOS refire onChange). */
  fileInputResetKey?: number;
  /** Índices alinhados a `additionalExamFiles`: chaves estáveis para lista (evita glitches em mobile). */
  additionalExamStableKeys?: string[];
  /** Nomes mostrados na lista (fallback quando `file.name` vem vazio no mobile). */
  additionalExamDisplayNames?: string[];
  /** Bloquear anexos (ex.: plano FREE na página «Gerar documento»). */
  attachDisabled?: boolean;
  attachDisabledHint?: string;
}

export function EvolutionEnrichmentTools({
  subtitle = "Ferramentas opcionais para enriquecer sua evolução",
  isAddingAudio,
  startAdditionalRecording,
  stopAdditionalRecording,
  isProcessingAdditional,
  isRevisingWithAI,
  additionalExamFiles,
  handleAdditionalExamUpload,
  handleRemoveAdditionalExam,
  processAdditionalExams,
  reviseWithAI,
  additionalRawTranscription,
  fileInputResetKey = 0,
  additionalExamStableKeys,
  additionalExamDisplayNames,
  attachDisabled = false,
  attachDisabledHint,
}: EvolutionEnrichmentToolsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const filePickerDisabled =
    attachDisabled ||
    additionalExamFiles.length >= 3 ||
    isProcessingAdditional ||
    isRevisingWithAI;

  const attachAccept =
    "application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp";

  const purpleAttachClass =
    "bg-purple-600 text-white hover:bg-purple-700 focus-visible:ring-purple-500/30 min-h-11 min-w-[11rem] touch-manipulation";

  return (
    <Card className="bg-white dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 mb-6">
      <CardContent className="pt-6">
        <div className="space-y-4">
          <p className="text-slate-600 dark:text-slate-400 text-sm text-center">
            {subtitle}
          </p>
          {attachDisabled && attachDisabledHint ? (
            <p className="text-amber-700 dark:text-amber-400 text-xs text-center px-2">
              {attachDisabledHint}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-3 justify-center">
            {!isAddingAudio ? (
              <Button
                onClick={startAdditionalRecording}
                disabled={isProcessingAdditional || isRevisingWithAI}
                className="bg-blue-600 hover:bg-blue-700 gap-2"
                size="sm"
              >
                <Mic className="h-4 w-4" />
                Acrescentar com áudio
              </Button>
            ) : (
              <Button
                onClick={stopAdditionalRecording}
                className="bg-red-600 hover:bg-red-700 gap-2 animate-pulse"
                size="sm"
              >
                <Square className="h-4 w-4" />
                Parar gravação
              </Button>
            )}

            <input
              key={`doc-attach-${fileInputResetKey}`}
              ref={fileInputRef}
              type="file"
              accept={attachAccept}
              multiple
              disabled={filePickerDisabled}
              onChange={handleAdditionalExamUpload}
              className="hidden"
              aria-hidden
              tabIndex={-1}
            />
            <Button
              type="button"
              disabled={filePickerDisabled}
              size="sm"
              className={`${purpleAttachClass} gap-2`}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4" />
              Anexar arquivos
              {additionalExamFiles.length > 0 && (
                <span className="bg-purple-800 px-1.5 py-0.5 rounded text-xs">
                  {additionalExamFiles.length}
                </span>
              )}
            </Button>

            <Button
              onClick={reviseWithAI}
              disabled={isRevisingWithAI || isProcessingAdditional || isAddingAudio}
              className="bg-emerald-600 hover:bg-emerald-700 gap-2"
              size="sm"
            >
              {isRevisingWithAI ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Revisando...
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  Revisar com IA
                </>
              )}
            </Button>
          </div>

          {isAddingAudio && (
            <div className="mt-4">
              <div className="flex items-center gap-2 justify-center mb-2">
                <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                <p className="text-red-400 text-sm">Gravando áudio adicional...</p>
              </div>
              {additionalRawTranscription && (
                <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg p-3 max-h-32 overflow-y-auto">
                  <p className="text-slate-700 dark:text-slate-300 text-sm">
                    {additionalRawTranscription}
                  </p>
                </div>
              )}
            </div>
          )}

          {isProcessingAdditional && (
            <div className="flex items-center gap-2 justify-center mt-4">
              <Loader2 className="h-5 w-5 animate-spin text-blue-500" />
              <p className="text-slate-600 dark:text-slate-300 text-sm">
                Processando informações...
              </p>
            </div>
          )}

          {additionalExamFiles.length > 0 && (
            <div className="space-y-2 mt-4">
              <p className="text-slate-500 dark:text-slate-400 text-xs text-center">
                Arquivos para processar:
              </p>
              <p className="text-slate-500 dark:text-slate-400 text-[11px] text-center px-1">
                Toque em «Processar» para a IA ler os ficheiros e acrescentar ao texto-base de forma complementar.
              </p>
              {additionalExamFiles.map((file, index) => (
                <div
                  key={
                    additionalExamStableKeys?.[index] ??
                    `${file.name}-${file.size}-${file.lastModified}-${index}`
                  }
                  className="flex justify-between items-center bg-slate-100 dark:bg-slate-800 p-2 rounded border border-slate-200 dark:border-slate-700 gap-2"
                >
                  <p className="text-sm text-slate-700 dark:text-slate-300 truncate flex-1 min-w-0">
                    {additionalExamDisplayNames?.[index]?.trim() ||
                      file.name?.trim() ||
                      `Anexo ${index + 1}`}
                  </p>
                  <button
                    onClick={() => handleRemoveAdditionalExam(index)}
                    className="text-red-500 hover:text-red-700 transition-colors shrink-0"
                    type="button"
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
              <Button
                onClick={processAdditionalExams}
                disabled={isProcessingAdditional}
                className="w-full bg-purple-600 hover:bg-purple-700 gap-2 mt-2"
                size="sm"
              >
                {isProcessingAdditional ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processando...
                  </>
                ) : (
                  <>
                    <FileText className="h-4 w-4" />
                    Processar {additionalExamFiles.length} arquivo(s)
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
