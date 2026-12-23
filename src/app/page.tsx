import type { Metadata } from "next";
import { AudienceGateway } from "@/components/landing/AudienceGateway";
import { SocialProofSection } from "@/components/public/SocialProofSection";
import { JsonLd } from "@/components/seo/JsonLd";
import { SeoQuestionBlock } from "@/components/seo/SeoQuestionBlock";
import { gatewayPageJsonLdGraph } from "@/lib/seo/structured-data";
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/seo/site-config";

/** Gateway de audiência (dados públicos só se houver prova social aprovada). */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: SITE_TITLE },
  description: SITE_DESCRIPTION,
  alternates: { canonical: SITE_URL },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
  },
  twitter: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export default function Home() {
  return (
    <>
      <JsonLd data={gatewayPageJsonLdGraph()} />
      <AudienceGateway />
      {/* Seção de prova social: só renderiza com depoimentos aprovados + consentimento. */}
      <SocialProofSection />
      <SeoQuestionBlock audience="home" />
    </>
  );
}
