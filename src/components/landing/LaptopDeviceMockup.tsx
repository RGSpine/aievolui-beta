import type { ReactNode } from "react";
import {
  landingDeviceMockupAccentDetailClass,
  landingDeviceMockupBorderClass,
  landingPhotoSurfaceClass,
} from "@/components/landing/landing-panel-styles";
import { cn } from "@/lib/utils";

type Props = {
  children: ReactNode;
  className?: string;
  /** Rótulo acessível do dispositivo */
  ariaLabel?: string;
};

/**
 * Mockup de notebook (CSS) — moldura landscape 16:10 para vídeo ou screenshot.
 * Par desktop do PhoneDeviceMockup nos painéis da landing.
 */
export function LaptopDeviceMockup({
  children,
  className,
  ariaLabel = "Demonstração no computador",
}: Props) {
  return (
    <div
      className={cn("relative mx-auto w-[min(88vw,44rem)] select-none", className)}
      role="img"
      aria-label={ariaLabel}
    >
      {/* Tampa / tela */}
      <div
        className={cn(
          "relative rounded-t-[0.85rem] border bg-gradient-to-b from-muted via-card to-muted p-[0.45rem] dark:from-muted/90 dark:via-card dark:to-muted/80",
          landingDeviceMockupBorderClass,
          landingPhotoSurfaceClass,
        )}
      >
        {/* Webcam */}
        <div
          className="pointer-events-none absolute left-1/2 top-[0.65rem] z-20 h-1 w-1 -translate-x-1/2 rounded-full bg-muted-foreground/35"
          aria-hidden
        />

        <div className="overflow-hidden rounded-[0.35rem] bg-black ring-1 ring-black/25">
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-black">
            {children}
          </div>
        </div>
      </div>

      {/* Dobradiça */}
      <div
        className={cn(
          "mx-auto h-[0.35rem] w-[98%] rounded-sm bg-gradient-to-b to-muted-foreground/25",
          landingDeviceMockupAccentDetailClass,
          "from-[color:var(--primary-dark)] dark:from-white/85",
        )}
        aria-hidden
      />

      {/* Base / teclado */}
      <div className="relative mx-auto w-[106%] -translate-x-[3%]">
        <div
          className={cn(
            "h-[0.85rem] rounded-b-[0.55rem] bg-gradient-to-b from-muted-foreground/20 via-muted to-border/70 dark:from-muted-foreground/30 dark:via-muted/90 dark:to-border/60",
            landingPhotoSurfaceClass,
          )}
          aria-hidden
        />
        <div
          className={cn(
            "mx-auto mt-[0.15rem] h-[0.28rem] w-[94%] rounded-full opacity-70",
            landingDeviceMockupAccentDetailClass,
          )}
          aria-hidden
        />
      </div>
    </div>
  );
}
