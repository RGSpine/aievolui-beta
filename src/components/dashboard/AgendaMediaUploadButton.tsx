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
        "border-primary/40 bg-gradient-to-br from-primary/10 via-card to-muted",
        "shadow-sm hover:border-primary hover:shadow-[var(--shadow-elevation-2)] hover:from-primary/15 hover:to-muted",
        "dark:border-primary/50 dark:from-primary/20 dark:via-card dark:to-muted/80",
        "dark:hover:border-primary dark:hover:from-primary/25",
        busy && "pointer-events-none opacity-60",
        className,
      )}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md transition-transform group-hover:scale-105">
        {processing ? (
          <Loader2 className="h-6 w-6 animate-spin" aria-hidden />
        ) : (
          <Camera className="h-6 w-6" aria-hidden />
        )}
      </span>
      <span className="flex items-center gap-1.5 text-sm font-semibold text-primary dark:text-primary">
        <ImagePlus className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
        Tirar foto / subir arquivo
      </span>
      <span className="text-xs text-muted-foreground">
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
