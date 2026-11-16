import type { Metadata } from "next";
import { AudienceGateway } from "@/components/landing/AudienceGateway";
import { JsonLd } from "@/components/seo/JsonLd";
import { SeoQuestionBlock } from "@/components/seo/SeoQuestionBlock";
import { gatewayPageJsonLdGraph } from "@/lib/seo/structured-data";
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/seo/site-config";

/** Pré-render estático do gateway de audiência. */
export const dynamic = "force-static";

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
      <SeoQuestionBlock audience="home" />
    </>
  );
}
