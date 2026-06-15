"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Sparkles, X } from "lucide-react";

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  /** Título do modal (ex: "Limite atingido" ou "Recurso exclusivo") */
  title?: string;
  /** Mensagem amigável (ex: "Você atingiu o limite de evoluções do seu plano.") */
  message?: string;
  /** Texto do botão principal (padrão: "Ver planos e fazer upgrade") */
  upgradeLabel?: string;
}

const DEFAULT_TITLE = "Recurso exclusivo";
const DEFAULT_MESSAGE =
  "Este recurso está disponível em planos pagos. Faça upgrade para continuar aproveitando ao máximo o AI.Evolui.";

export function UpgradeModal({
  open,
  onClose,
  title = DEFAULT_TITLE,
  message = DEFAULT_MESSAGE,
  upgradeLabel = "Ver planos e fazer upgrade",
}: UpgradeModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl max-w-md w-full p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-green-600/15 text-green-700 dark:bg-green-500/20 dark:text-green-300">
              <Sparkles className="w-5 h-5" />
            </div>
            <h2
              id="upgrade-modal-title"
              className="text-lg font-semibold text-slate-900 dark:text-slate-100"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-slate-600 dark:text-slate-400 text-sm mb-6">
          {message}
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <Link href="/dashboard/planos" className="flex-1">
            <Button className="w-full bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white">
              {upgradeLabel}
            </Button>
          </Link>
          <Button variant="outline" onClick={onClose} className="sm:w-auto">
            Fechar
          </Button>
        </div>
      </div>
    </div>
  );
}
