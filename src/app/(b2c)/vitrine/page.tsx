import type { Metadata } from "next";
import { Suspense } from "react";
import { MarketplaceShowcase } from "@/components/b2c/MarketplaceShowcase";
import { getExistingB2cPatientViewer } from "@/lib/b2c/patient-session";
import { parseShowcaseSearch } from "@/lib/marketplace/showcase-search";
import { SITE_NAME } from "@/lib/seo/site-config";

export const metadata: Metadata = {
  title: `Vitrine · ${SITE_NAME}`,
  description:
    "Vitrine de profissionais na AI.Evolui: encontre especialidade e local e marque consulta ligada ao Mapa de Saúde.",
};

type PageProps = {
  searchParams?: Promise<{
    profissao?: string;
    especialidade?: string;
    regiao?: string;
    cidade?: string;
    bairro?: string;
    dia?: string;
    horario?: string;
    raio?: string;
    lat?: string;
    lng?: string;
  }>;
};

export default async function VitrinePage({ searchParams }: PageProps) {
  const params = searchParams ? await searchParams : {};
  const search = parseShowcaseSearch(params);
  const viewer = await getExistingB2cPatientViewer();

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-8 text-sm text-muted-foreground">
          Carregando vitrine…
        </div>
      }
    >
      <MarketplaceShowcase
        search={search}
        audience={viewer ? "patient" : "public"}
      />
    </Suspense>
  );
}
