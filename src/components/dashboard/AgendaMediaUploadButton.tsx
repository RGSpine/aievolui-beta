"use client";

import { Camera, ImagePlus, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  disabled?: boolean;
  processing?: boolean;
  accept?: string;
  onFileSelected: (file: File) => void | Promise<void>;
  className?: string;
};

/**
 * Botão destacado para tirar foto ou subir ficheiro (agenda / anotações).
 */
export function AgendaMediaUploadButton({
  disabled = false,
  processing = false,
  accept = "image/jpeg,image/png,image/webp,application/pdf",
  onFileSelected,
  className,
}: Props) {
  const busy = disabled || processing;

  return (
    <label
      className={cn(
        "group relative flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-all",
        "border-blue-300/90 bg-gradient-to-br from-blue-50 via-white to-indigo-50",
        "shadow-sm hover:border-blue-500 hover:shadow-md hover:from-blue-100 hover:to-indigo-100",
        "dark:border-blue-700/80 dark:from-blue-950/50 dark:via-slate-900 dark:to-indigo-950/40",
        "dark:hover:border-blue-500 dark:hover:from-blue-950/70",
        busy && "pointer-events-none opacity-60",
        className,
      )}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-md transition-transform group-hover:scale-105">
        {processing ? (
          <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
        ) : (
          <Camera className="h-6 w-6" aria-hidden />
        )}
      </span>
      <span className="flex items-center gap-1.5 text-sm font-semibold text-blue-800 dark:text-blue-200">
        <ImagePlus className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
        Tirar foto / subir arquivo
      </span>
      <span className="text-xs text-slate-500 dark:text-slate-400">
        JPEG, PNG, WebP ou PDF (máx. 4 MB)
      </span>
      <input
        type="file"
        accept={accept}
        capture="environment"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null;
          e.target.value = "";
          if (f) void Promise.resolve(onFileSelected(f));
        }}
      />
    </label>
  );
}
