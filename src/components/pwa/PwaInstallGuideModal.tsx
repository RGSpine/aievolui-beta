"use client";

import Link from "next/link";
import { Monitor, Share, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pwaInstallTutorialHash, type PwaInstallPlatform } from "@/lib/pwa-install";

export type PwaInstallGuideKind = "ios" | "android" | "desktop";

const GUIDE_COPY: Record<
  PwaInstallGuideKind,
  { title: string; subtitle: string; steps: string[]; hashPlatform: PwaInstallPlatform }
> = {
  ios: {
    title: "Instalar no iPhone",
    subtitle: "O Safari não permite instalação automática — são 3 toques:",
    hashPlatform: "ios",
    steps: [
      "Toque em Compartilhar na barra inferior do Safari.",
      "Escolha Adicionar à Tela de Início.",
      "Confirme em Adicionar e abra sempre pelo ícone na tela inicial.",
    ],
  },
  android: {
    title: "Instalar no Android",
    subtitle: "Se o prompt nativo não apareceu, use o menu do Chrome:",
    hashPlatform: "android",
    steps: [
      "Toque no menu (⋮) no canto superior direito do Chrome.",
      "Escolha Instalar app ou Adicionar à tela inicial.",
      "Confirme e abra pelo ícone na tela inicial.",
    ],
  },
  desktop: {
    title: "Instalar no computador",
    subtitle: "Use o ícone de instalação na barra de endereço do Chrome ou Edge:",
    hashPlatform: "desktop",
    steps: [
      "Procure o ícone de instalar (⊕ ou monitor) à direita da barra de endereço.",
      "Clique em Instalar ou Instalar AI.Evolui.",
      "Abra pelo atalho criado na área de trabalho ou menu Iniciar.",
    ],
  },
};

export function PwaInstallGuideModal({
  kind,
  open,
  onClose,
  localDevHint,
}: {
  kind: PwaInstallGuideKind | null;
  open: boolean;
  onClose: () => void;
  localDevHint?: boolean;
}) {
  if (!open || !kind) return null;

  const copy = GUIDE_COPY[kind];
  const Icon = kind === "desktop" ? Monitor : kind === "ios" ? Share : Smartphone;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/55 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2
              id="pwa-install-guide-title"
              className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              <Icon className="h-5 w-5 text-blue-600 dark:text-blue-400" aria-hidden />
              {copy.title}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{copy.subtitle}</p>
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

        {localDevHint ? (
          <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
            Ambiente local: para ícone e sessão corretos, teste em{" "}
            <strong>www.aievolui.com.br</strong> ou rode{" "}
            <code className="rounded bg-amber-100 px-1 dark:bg-amber-900/60">npm run pwa:test</code>{" "}
            com{" "}
            <code className="rounded bg-amber-100 px-1 dark:bg-amber-900/60">
              NEXT_PUBLIC_ENABLE_PWA_INSTALL_DEV=1
            </code>
            .
          </p>
        ) : null}

        <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
          {copy.steps.map((step, index) => (
            <li
              key={step}
              className="flex gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                {index + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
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
            <Link href={`/como-baixar-app${pwaInstallTutorialHash(copy.hashPlatform)}`}>
              Ver vídeo tutorial
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
