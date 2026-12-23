import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MarketingPanel } from "@/components/admin/marketing/MarketingPanel";

export const metadata: Metadata = {
  title: "Marketing — AI.Evolui",
  robots: { index: false, follow: false },
};

export default function AdminMarketingPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-foreground">
            Diretor de Marketing
          </h2>
          <p className="text-sm text-muted-foreground">
            Pauta → rascunho → aprovação → agendamento. Publicação no Instagram
            chega na fase seguinte; nada é publicado daqui sem aprovação.
          </p>
        </div>
        <Link
          href="/admin/marketing/conexao"
          className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
        >
          Conexão Instagram <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
      <MarketingPanel />
    </div>
  );
}
