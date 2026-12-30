import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { InstagramDiagnosticsPanel } from "@/components/admin/marketing/InstagramDiagnosticsPanel";

export const metadata: Metadata = {
  title: "Conexão Instagram — AI.Evolui",
  robots: { index: false, follow: false },
};

export default function InstagramConnectionPage() {
  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin/marketing"
          className="mb-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3 w-3" /> Marketing
        </Link>
        <h2 className="text-xl font-semibold text-foreground">
          Conexão Instagram
        </h2>
        <p className="text-sm text-muted-foreground">
          Diagnóstico somente-leitura da Graph API. Nada é publicado a partir
          desta tela.
        </p>
      </div>
      <InstagramDiagnosticsPanel />
    </div>
  );
}
