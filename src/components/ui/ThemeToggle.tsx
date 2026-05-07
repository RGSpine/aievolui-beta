"use client";

import { useTheme } from "next-themes";
import { Sun, Moon } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * Interruptor modo claro/escuro.
 * Lua sempre à esquerda (modo escuro), sol sempre à direita (modo claro).
 * Modo ativo: relevo destacado; o outro ícone acompanha o tom do tema.
 */
export function ThemeToggle() {
  const { setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setMounted(true));
  }, []);

  if (!mounted) {
    return (
      <div
        className="h-8 w-[4.5rem] rounded-full border-2 border-slate-400 bg-slate-200 shadow-[0_4px_12px_-4px_rgba(15,23,42,0.12)] dark:border-slate-500 dark:bg-slate-800 dark:shadow-[0_6px_18px_-4px_rgba(0,0,0,0.4)]"
        aria-hidden
      />
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="relative flex h-8 w-[4.5rem] items-center overflow-hidden rounded-full border-2 border-slate-400 bg-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_0_0_1px_rgba(15,23,42,0.05),0_4px_14px_-4px_rgba(15,23,42,0.15),0_12px_28px_-10px_rgba(15,23,42,0.12)] transition-[colors,box-shadow,transform] focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-slate-50 active:translate-y-px dark:border-slate-500 dark:bg-slate-800 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_0_0_1px_rgba(0,0,0,0.4),0_6px_20px_-4px_rgba(0,0,0,0.5),0_16px_40px_-12px_rgba(0,0,0,0.4)] dark:focus:ring-offset-slate-950"
      aria-label={isDark ? "Ativar modo claro" : "Ativar modo escuro"}
      title={isDark ? "Ativar modo claro" : "Ativar modo escuro"}
    >
      {/* Fundo de destaque que desliza: escuro no modo escuro (lado esquerdo), claro no modo claro (lado direito) */}
      <span
        className={`absolute inset-y-0 w-1/2 rounded-full transition-all duration-200 ${
          isDark
            ? "left-0 bg-slate-700 dark:bg-slate-600 shadow-inner"
            : "left-1/2 bg-amber-200/90 shadow-inner ring-1 ring-inset ring-amber-500/35"
        }`}
        aria-hidden
      />

      {/* Lua sempre à esquerda: no modo escuro em relevo (clara), no modo claro tom branco/suave */}
      <span
        className={`absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${
          isDark ? "text-slate-200" : "text-slate-500"
        }`}
      >
        <Moon className="w-4 h-4" />
      </span>

      {/* Sol à direita: modo claro ativo — tom dourado (única exceção ao verde da UI) */}
      <span
        className={`absolute right-3 top-1/2 -translate-y-1/2 transition-colors ${
          isDark ? "text-slate-500" : "text-amber-600"
        }`}
      >
        <Sun className="w-4 h-4" />
      </span>
    </button>
  );
}
