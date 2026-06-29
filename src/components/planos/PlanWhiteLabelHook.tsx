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
        "group mx-auto flex max-w-2xl items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-center text-sm text-primary transition-colors hover:border-primary hover:bg-primary/15 dark:border-primary/40 dark:bg-primary/15 dark:hover:border-primary dark:hover:bg-primary/20",
        className,
      )}
    >
      <Sparkles
        className="h-4 w-4 shrink-0 text-primary group-hover:text-primary/80"
        aria-hidden
      />
      <span>
        Quer criar a plataforma com a sua cara e funções?{" "}
        <span className="font-semibold underline decoration-primary/80 underline-offset-2">
          Clique aqui!
        </span>
      </span>
    </Link>
  );
}
