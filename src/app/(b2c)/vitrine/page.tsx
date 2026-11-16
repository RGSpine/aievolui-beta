import type { Metadata } from "next";
import { Suspense } from "react";
import { MarketplaceShowcase } from "@/components/b2c/MarketplaceShowcase";
import { JsonLd } from "@/components/seo/JsonLd";
import { getExistingB2cPatientViewer } from "@/lib/b2c/patient-session";
import { getMarketplaceShowcaseProfessionals } from "@/lib/marketplace/showcase-data";
import { parseShowcaseSearch } from "@/lib/marketplace/showcase-search";
import { professionPublicLabel } from "@/lib/profession-options";
import { vitrinePageJsonLdGraph } from "@/lib/seo/structured-data";
import { SITE_NAME, SITE_URL } from "@/lib/seo/site-config";

export const metadata: Metadata = {
  title: `Vitrine · ${SITE_NAME}`,
  description:
    "Vitrine de profissionais na AI.Evolui: encontre especialidade e local e marque consulta ligada ao Mapa de Saúde.",
  alternates: { canonical: "/vitrine" },
  openGraph: {
    title: `Vitrine de profissionais · ${SITE_NAME}`,
    description:
      "Profissionais publicados com profissão, especialidade e cidade. Reserva vinculada ao Mapa de Saúde.",
    url: `${SITE_URL}/vitrine`,
  },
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

/** Cards exibidos no JSON-LD — apenas o que já é público para visitante. */
async function showcaseListItems() {
  try {
    const professionals = await getMarketplaceShowcaseProfessionals({
      audience: "public",
    });
    return professionals.map((professional) => ({
      id: professional.profileId,
      name: professional.name,
      professionLabel: professionPublicLabel(professional.profession),
      city: professional.city,
    }));
  } catch {
    return [];
  }
}

export default async function VitrinePage({ searchParams }: PageProps) {
  const params = searchParams ? await searchParams : {};
  const search = parseShowcaseSearch(params);
  const viewer = await getExistingB2cPatientViewer();
  const listItems = await showcaseListItems();

  return (
    <>
      {listItems.length > 0 ? <JsonLd data={vitrinePageJsonLdGraph(listItems)} /> : null}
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
    </>
  );
}
