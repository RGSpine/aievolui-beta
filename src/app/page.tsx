import type { Metadata } from "next";
import { AudienceGateway } from "@/components/landing/AudienceGateway";
import { JsonLd } from "@/components/seo/JsonLd";
import { gatewayPageJsonLdGraph } from "@/lib/seo/structured-data";
import { SITE_NAME } from "@/lib/seo/site-config";

/** Pré-render estático do gateway de audiência. */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: `${SITE_NAME} — Profissionais e pacientes`,
  description:
    "Escolha seu espaço no AI.Evolui: ferramentas clínicas para profissionais ou Mapa de Saúde para pacientes.",
};

export default function Home() {
  return (
    <>
      <JsonLd data={gatewayPageJsonLdGraph()} />
      <AudienceGateway />
    </>
  );
}
