"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Download, Loader2, Share, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  isPwaStandalone,
  pwaInstallTutorialHash,
  shouldOfferPwaInstallOnPath,
} from "@/lib/pwa-install";
import { usePwaInstall } from "@/components/pwa/PwaInstallProvider";

function IosInstallGuide({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/55 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-ios-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2
              id="pwa-ios-guide-title"
              className="text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              Instalar no iPhone
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              O Safari não permite instalação automática — são 3 toques:
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Fechar guia de instalação"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
          <li className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
              1
            </span>
            <span>
              Toque em <strong>Compartilhar</strong>{" "}
              <Share className="inline h-4 w-4 align-text-bottom text-blue-600" aria-hidden /> na barra
              inferior do Safari.
            </span>
          </li>
          <li className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
              2
            </span>
            <span>
              Escolha <strong>Adicionar à Tela de Início</strong>.
            </span>
          </li>
          <li className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
              3
            </span>
            <span>
              Confirme em <strong>Adicionar</strong>. Abra sempre pelo ícone na tela inicial.
            </span>
          </li>
        </ol>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            className="flex-1 bg-blue-600 text-white hover:bg-blue-700"
            onClick={onClose}
          >
            Entendi
          </Button>
          <Button type="button" variant="outline" className="flex-1" asChild>
            <Link href="/como-baixar-app#ios">Ver vídeo tutorial</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

export function PwaInstallBanner() {
  const pathname = usePathname();
  const ctx = usePwaInstall();

  if (!ctx?.visible) return null;
  if (isPwaStandalone()) return null;
  if (!shouldOfferPwaInstallOnPath(pathname)) return null;

  const { platform, canNativePrompt, iosGuideOpen, installing, install, dismiss, closeIosGuide } =
    ctx;

  const tutorialHref = `/como-baixar-app${pwaInstallTutorialHash(platform)}`;
  const subtitle = canNativePrompt
    ? "Instalação nativa — um toque e pronto."
    : platform === "ios"
      ? "Gravação otimizada em tela cheia, como um app."
      : "Acesso rápido na tela inicial ou na área de trabalho.";

  return (
    <>
      <div
        className={cn(
          "pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex justify-center p-3 sm:p-4",
          "pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        )}
        role="region"
        aria-label="Instalar aplicativo AI.Evolui"
      >
        <div
          className={cn(
            "pointer-events-auto w-full max-w-xl overflow-hidden rounded-2xl border shadow-xl",
            "border-blue-200/80 bg-gradient-to-br from-white via-blue-50/90 to-slate-50",
            "dark:border-blue-900/50 dark:from-slate-900 dark:via-slate-900 dark:to-slate-950",
          )}
        >
          <div className="flex items-start gap-3 p-4 sm:gap-4 sm:p-5">
            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-[#0f172a] shadow-sm dark:border-slate-700 sm:h-14 sm:w-14">
              <Image
                src="/icons/icon-192.png"
                alt=""
                width={56}
                height={56}
                className="h-full w-full object-cover"
                priority
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <Smartphone className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden />
                    Instale o AI.Evolui
                  </p>
                  <p className="mt-0.5 text-xs leading-snug text-slate-600 dark:text-slate-400">
                    {subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={dismiss}
                  className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  aria-label="Fechar aviso de instalação"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={installing}
                  onClick={() => void install()}
                  className="gap-1.5 bg-blue-600 font-semibold text-white hover:bg-blue-700"
                >
                  {installing ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <Download className="h-4 w-4" aria-hidden />
                  )}
                  Baixar app
                </Button>
                {!canNativePrompt && platform !== "ios" ? (
                  <Button type="button" size="sm" variant="outline" className="border-slate-300" asChild>
                    <Link href={tutorialHref}>Como instalar</Link>
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>

      <IosInstallGuide open={iosGuideOpen} onClose={closeIosGuide} />
    </>
  );
}
