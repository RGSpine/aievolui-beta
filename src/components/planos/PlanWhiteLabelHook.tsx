"use client";

import Link from "next/link";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  href: string;
  className?: string;
};

export function PlanWhiteLabelHook({ href, className }: Props) {
  return (
    <Link
      href={href}
      className={cn(
        "group mx-auto flex max-w-2xl items-center justify-center gap-2 rounded-xl border border-violet-200/80 bg-violet-50/80 px-4 py-3 text-center text-sm text-violet-900 transition-colors hover:border-violet-300 hover:bg-violet-100/90 dark:border-violet-800/60 dark:bg-violet-950/40 dark:text-violet-100 dark:hover:border-violet-700 dark:hover:bg-violet-950/70",
        className,
      )}
    >
      <Sparkles
        className="h-4 w-4 shrink-0 text-violet-600 group-hover:text-violet-700 dark:text-violet-400"
        aria-hidden
      />
      <span>
        Quer criar a plataforma com a sua cara e funções?{" "}
        <span className="font-semibold underline decoration-violet-400/80 underline-offset-2">
          Clique aqui!
        </span>
      </span>
    </Link>
  );
}
