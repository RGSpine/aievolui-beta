"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { motion } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { clinicalPanelTransition } from "@/design/motion-presets";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";
import {
  HOME_LANDING_PANELS,
  type HomeLandingPanelDef,
} from "@/components/landing/home-landing-panels";
import { landingMobileNavButtonClass, landingPhotoSurfaceClass, landingPhotoTypeClass } from "@/components/landing/landing-panel-styles";

type LandingScrollApi = {
  scrollToPanelId: (panelId: string) => void;
  activeIndex: number;
};

const LandingScrollContext = createContext<LandingScrollApi | null>(null);

export function useLandingScroll(): LandingScrollApi {
  const ctx = useContext(LandingScrollContext);
  if (!ctx) {
    throw new Error("useLandingScroll must be used within HomeLandingHorizontalShell");
  }
  return ctx;
}

type Props = {
  header: ReactNode;
  children: ReactNode;
  panelCount?: number;
};

export function HomeLandingHorizontalShell({
  header,
  children,
  panelCount = HOME_LANDING_PANELS.length,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const reduced = useReducedMotion();

  const updateActiveIndex = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const width = el.clientWidth || 1;
    const index = Math.round(el.scrollLeft / width);
    setActiveIndex(Math.min(Math.max(index, 0), panelCount - 1));
  }, [panelCount]);

  const scrollToIndex = useCallback(
    (index: number, behavior: ScrollBehavior = "smooth") => {
      const el = scrollRef.current;
      if (!el) return;
      const clamped = Math.min(Math.max(index, 0), panelCount - 1);
      el.scrollTo({ left: clamped * el.clientWidth, behavior });
    },
    [panelCount],
  );

  const scrollToPanelId = useCallback(
    (panelId: string) => {
      const index = HOME_LANDING_PANELS.findIndex((p) => p.id === panelId);
      if (index >= 0) scrollToIndex(index);
    },
    [scrollToIndex],
  );

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    updateActiveIndex();
    el.addEventListener("scroll", updateActiveIndex, { passive: true });
    window.addEventListener("resize", updateActiveIndex);

    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const target = event.target as HTMLElement | null;
      const panel = target?.closest("[data-landing-panel]");
      const scrollable = panel?.querySelector(
        ".landing-panel-scroll-mobile, .landing-panel-scroll",
      ) as HTMLElement | null;
      if (scrollable && scrollable.scrollHeight > scrollable.clientHeight) {
        const atTop = scrollable.scrollTop <= 0;
        const atBottom =
          scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 2;
        if ((event.deltaY > 0 && !atBottom) || (event.deltaY < 0 && !atTop)) return;
      }
      event.preventDefault();
      el.scrollLeft += event.deltaY;
    };

    el.addEventListener("wheel", onWheel, { passive: false });

    let touchStartX = 0;
    let touchStartY = 0;
    let touchAxis: "x" | "y" | null = null;

    const onTouchStart = (event: TouchEvent) => {
      touchAxis = null;
      const touch = event.touches[0];
      if (!touch) return;
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
    };

    const onTouchMove = (event: TouchEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target?.closest(".landing-panel-scroll-mobile")) return;

      const touch = event.touches[0];
      if (!touch) return;
      const dx = touch.clientX - touchStartX;
      const dy = touch.clientY - touchStartY;

      if (!touchAxis && (Math.abs(dx) > 12 || Math.abs(dy) > 12)) {
        touchAxis = Math.abs(dy) > Math.abs(dx) ? "y" : "x";
      }

      if (touchAxis === "y") {
        event.stopPropagation();
      }
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: true });

    return () => {
      el.removeEventListener("scroll", updateActiveIndex);
      window.removeEventListener("resize", updateActiveIndex);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
    };
  }, [updateActiveIndex]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, scrollToIndex]);

  useEffect(() => {
    const scrollToHash = () => {
      const hash = window.location.hash.replace("#", "");
      if (hash) scrollToPanelId(hash);
    };
    scrollToHash();
    window.addEventListener("hashchange", scrollToHash);
    return () => window.removeEventListener("hashchange", scrollToHash);
  }, [scrollToPanelId]);

  const progress = panelCount > 1 ? (activeIndex + 1) / panelCount : 1;

  return (
    <LandingScrollContext.Provider value={{ scrollToPanelId, activeIndex }}>
      <div className="relative h-dvh w-full overflow-hidden bg-transparent text-foreground">
      <div className="pointer-events-none fixed inset-0 z-0">
        <Image
          src="/imagem%20de%20fundo%20p%C3%A1gina%20profissional%20mobile%20teste.jpg"
          alt="imagem de fundo página profissional mobile teste"
          fill
          priority
          unoptimized
          sizes="100vw"
          className="object-cover object-center md:hidden"
        />
        <Image
          src="/imagem%20de%20fundo%20p%C3%A1gina%20profissional.jpg"
          alt="imagem de fundo página profissional"
          fill
          priority
          unoptimized
          sizes="100vw"
          className="hidden object-cover object-center md:block"
        />
        <div aria-hidden className="absolute inset-0 bg-[#0c1222]/22" />
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-50">
        <div className="pointer-events-auto">{header}</div>
      </div>

      <div
        ref={scrollRef}
        className="relative z-10 flex h-dvh w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&>[data-landing-panel]]:min-w-full [&>[data-landing-panel]]:flex-[0_0_100%] [&::-webkit-scrollbar]:hidden"
        role="region"
        aria-roledescription="carrossel"
        aria-label="Apresentação da AI.Evolui"
        tabIndex={0}
      >
        {children}
      </div>

      {/* Barra de progresso */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-40 h-1 bg-border/60"
        aria-hidden
      >
        <motion.div
          className="h-full bg-primary"
          initial={false}
          animate={{ width: `${progress * 100}%` }}
          transition={reduced ? { duration: 0 } : clinicalPanelTransition}
        />
      </div>

      {/* Dots — painel inicial sem hint textual (libera espaço para os botões) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-40 flex flex-col items-center gap-1.5 safe-area-pb md:bottom-5 md:gap-2">
        {activeIndex > 0 ? (
          <p className={cn("text-center text-xs font-medium text-white", landingPhotoTypeClass)}>
            Role para ver todo o conteúdo
          </p>
        ) : null}
        <div
          className={cn(
            "pointer-events-auto flex items-center gap-1.5 rounded-full border border-border/80 bg-background/90 px-3 py-2 backdrop-blur-md",
            landingPhotoSurfaceClass,
          )}
          role="tablist"
          aria-label="Seções da apresentação"
        >
          {HOME_LANDING_PANELS.map((panel: HomeLandingPanelDef, index) => (
            <button
              key={panel.id}
              type="button"
              role="tab"
              aria-selected={index === activeIndex}
              aria-label={panel.label}
              title={panel.label}
              className={cn(
                "h-2 rounded-full transition-all duration-300",
                index === activeIndex
                  ? "w-6 bg-primary"
                  : "w-2 bg-muted-foreground/35 hover:bg-muted-foreground/55",
              )}
              onClick={() => scrollToIndex(index)}
            />
          ))}
        </div>
      </div>

      {/* Setas desktop + indução ao scroll no painel inicial */}
      <div className="pointer-events-none absolute inset-y-0 left-0 right-0 z-30 hidden items-center justify-between px-3 md:flex">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className={cn(
            "pointer-events-auto h-10 w-10 rounded-full border-border bg-background/90 backdrop-blur-md disabled:opacity-30",
            landingPhotoSurfaceClass,
          )}
          disabled={activeIndex <= 0}
          aria-label="Painel anterior"
          onClick={() => scrollToIndex(activeIndex - 1)}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          className={cn(
            "pointer-events-auto h-10 w-10 rounded-full border-border bg-background/90 backdrop-blur-md disabled:opacity-30",
            landingPhotoSurfaceClass,
          )}
          disabled={activeIndex >= panelCount - 1}
          aria-label="Próximo painel"
          onClick={() => scrollToIndex(activeIndex + 1)}
        >
          <ChevronRight className="h-5 w-5" aria-hidden />
        </Button>
      </div>

      <div className="pointer-events-none absolute inset-y-0 left-0 right-0 z-30 flex items-center justify-between px-1.5 safe-area-pl safe-area-pr md:hidden">
        {activeIndex > 0 ? (
          <button
            type="button"
            className={landingMobileNavButtonClass}
            onClick={() => scrollToIndex(activeIndex - 1)}
            aria-label="Painel anterior"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
        ) : (
          <span className="w-9 shrink-0" aria-hidden />
        )}

        {activeIndex < panelCount - 1 ? (
          <button
            type="button"
            className={landingMobileNavButtonClass}
            onClick={() => scrollToIndex(activeIndex + 1)}
            aria-label="Próximo painel"
          >
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        ) : (
          <span className="w-9 shrink-0" aria-hidden />
        )}
      </div>
      </div>
    </LandingScrollContext.Provider>
  );
}

export type { HomeLandingPanelDef };
