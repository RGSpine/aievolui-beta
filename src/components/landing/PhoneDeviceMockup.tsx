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
 * Mockup de smartphone (CSS) — moldura compacta, tela 9:16 para vídeo ou screenshot.
 * Não ocupa a viewport inteira; pensado para painéis mobile da landing.
 */
export function PhoneDeviceMockup({
  children,
  className,
  ariaLabel = "Demonstração no celular",
}: Props) {
  return (
    <div
      className={cn("relative mx-auto w-[min(68vw,17.5rem)] select-none", className)}
      role="img"
      aria-label={ariaLabel}
    >
      {/* Botões laterais — volume (esq.) */}
      <div
        className={cn(
          "absolute -left-[3px] top-[18%] h-7 w-[3px] rounded-l-sm",
          landingDeviceMockupAccentDetailClass,
        )}
        aria-hidden
      />
      <div
        className={cn(
          "absolute -left-[3px] top-[28%] h-10 w-[3px] rounded-l-sm",
          landingDeviceMockupAccentDetailClass,
        )}
        aria-hidden
      />
      <div
        className={cn(
          "absolute -left-[3px] top-[38%] h-10 w-[3px] rounded-l-sm",
          landingDeviceMockupAccentDetailClass,
        )}
        aria-hidden
      />
      {/* Power (dir.) */}
      <div
        className={cn(
          "absolute -right-[3px] top-[24%] h-14 w-[3px] rounded-r-sm",
          landingDeviceMockupAccentDetailClass,
        )}
        aria-hidden
      />

      <div
        className={cn(
          "relative rounded-[2.35rem] border-[3px] bg-gradient-to-b from-muted to-card p-[6px] dark:from-muted/80 dark:to-card",
          landingDeviceMockupBorderClass,
          landingPhotoSurfaceClass,
        )}
      >
        <div className="relative overflow-hidden rounded-[1.95rem] bg-black ring-1 ring-black/20">
          {/* Notch */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center pt-2"
            aria-hidden
          >
            <div className="h-[1.35rem] w-[5.5rem] rounded-full bg-black" />
          </div>

          {/* Área de tela 9:16 */}
          <div className="relative aspect-[9/16] w-full overflow-hidden bg-black pt-7">
            <div className="absolute inset-x-0 bottom-0 top-7 overflow-hidden rounded-b-[1.65rem]">
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
