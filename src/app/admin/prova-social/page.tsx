import type { Metadata } from "next";
import { SocialProofPanel } from "@/components/admin/social-proof/SocialProofPanel";

export const metadata: Metadata = {
  title: "Prova social — AI.Evolui",
  robots: { index: false, follow: false },
};

export default function AdminSocialProofPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground">Prova social</h2>
        <p className="text-sm text-muted-foreground">
          Métricas agregadas (anônimas, sem dados de paciente) e moderação de
          depoimentos. A seção do site só aparece com depoimentos aprovados,
          com consentimento explícito e ainda não revogado.
        </p>
      </div>
      <SocialProofPanel />
    </div>
  );
}
