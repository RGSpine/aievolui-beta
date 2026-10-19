"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { professionPublicLabel } from "@/lib/profession-options";
import { cn } from "@/lib/utils";

type Props = {
  options: string[];
  selected: string;
};

/**
 * Atalho por profissão na vitrine (query ?profissao=).
 * Especialidade entra como texto no formulário de busca.
 */
export function VitrineProfessionFilter({ options, selected }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();

  function apply(profession: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (profession) params.set("profissao", profession);
    else params.delete("profissao");
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/vitrine?${qs}` : "/vitrine");
    });
  }

  if (options.length === 0) return null;

  return (
    <div className="space-y-2">
      <Label className="text-sm text-foreground">
        Filtrar por profissão
        {pending ? (
          <Loader2 className="ml-2 inline h-3.5 w-3.5 animate-spin text-muted-foreground" />
        ) : null}
      </Label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => apply("")}
          className={cn(
            "min-h-[2.75rem] rounded-md border px-3 text-sm font-medium transition-colors",
            !selected
              ? "border-clinical bg-clinical text-white"
              : "border-border bg-card text-muted-foreground hover:bg-muted",
          )}
        >
          Todas
        </button>
        {options.map((profession) => {
          const active = selected === profession;
          return (
            <button
              key={profession}
              type="button"
              onClick={() => apply(profession)}
              className={cn(
                "min-h-[2.75rem] rounded-md border px-3 text-sm font-medium transition-colors",
                active
                  ? "border-clinical bg-clinical text-white"
                  : "border-border bg-card text-muted-foreground hover:bg-muted",
              )}
            >
              {professionPublicLabel(profession)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
