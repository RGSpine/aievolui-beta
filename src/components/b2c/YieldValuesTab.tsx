import Link from "next/link";
import { Zap } from "lucide-react";
import { countYieldShowcaseOffers } from "@/lib/marketplace/showcase-data";

/** Aba em destaque na vitrine para os horários da Gestão de Rendimento. */
export async function YieldValuesTab() {
  const count = await countYieldShowcaseOffers();

  return (
    <Link
      href="/vitrine/melhores-valores"
      className="flex min-h-[2.75rem] items-center justify-between gap-3 rounded-xl border border-success/50 bg-success/10 px-4 py-3 shadow-[var(--shadow-elevation-1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Zap className="h-4 w-4 shrink-0 text-success" aria-hidden />
        Encontre horários com os melhores valores
      </span>
      {count > 0 ? (
        <span className="rounded-md bg-success/15 px-2 py-1 text-xs font-medium text-success">
          {count}
        </span>
      ) : null}
    </Link>
  );
}
