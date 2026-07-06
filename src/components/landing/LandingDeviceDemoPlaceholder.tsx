import { Play } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  className?: string;
  label?: string;
};

/** Placeholder da área de vídeo nos mockups até o asset definitivo estar pronto. */
export function LandingDeviceDemoPlaceholder({
  className,
  label = "Vídeo em breve",
}: Props) {
  return (
    <div
      className={cn(
        "flex h-full w-full flex-col items-center justify-center gap-2.5 bg-gradient-to-b from-muted/90 to-muted px-4 text-center dark:from-muted/30 dark:to-black",
        className,
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border/80 bg-card/90 text-muted-foreground shadow-sm md:h-12 md:w-12">
        <Play className="h-5 w-5 fill-current opacity-60" aria-hidden />
      </div>
      <p className="text-xs font-semibold text-muted-foreground md:text-sm">{label}</p>
    </div>
  );
}
