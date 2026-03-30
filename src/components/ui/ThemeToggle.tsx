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
        className="w-[4.5rem] h-8 rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-600"
        aria-hidden
      />
    );
  }

  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="relative flex items-center w-[4.5rem] h-8 rounded-full border-2 border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-slate-50 dark:focus:ring-offset-slate-950 shadow-inner overflow-hidden"
      aria-label={isDark ? "Ativar modo claro" : "Ativar modo escuro"}
      title={isDark ? "Ativar modo claro" : "Ativar modo escuro"}
    >
      {/* Fundo de destaque que desliza: escuro no modo escuro (lado esquerdo), claro no modo claro (lado direito) */}
      <span
        className={`absolute inset-y-0 w-1/2 rounded-full transition-all duration-200 ${
          isDark
            ? "left-0 bg-slate-700 dark:bg-slate-600 shadow-inner"
            : "left-1/2 bg-amber-100 dark:bg-amber-900/30 shadow-inner"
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

      {/* Sol sempre à direita: no modo escuro tom padrão escuro, no modo claro luminoso */}
      <span
        className={`absolute right-3 top-1/2 -translate-y-1/2 transition-colors ${
          isDark ? "text-slate-500" : "text-amber-500"
        }`}
      >
        <Sun className="w-4 h-4" />
      </span>
    </button>
  );
}
