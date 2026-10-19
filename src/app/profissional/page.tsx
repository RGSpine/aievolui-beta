import type { Metadata } from "next";
import { HomeLandingHorizontalExperience } from "@/components/landing/HomeLandingHorizontalExperience";
import { HomeLandingHero } from "@/components/landing/HomeLandingHero";
import { JsonLd } from "@/components/seo/JsonLd";
import { profissionalPageJsonLdGraph } from "@/lib/seo/structured-data";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE } from "@/lib/seo/site-config";

/** Landing do profissional (antiga home). */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/profissional" },
};

export default function ProfissionalLandingPage() {
  return (
    <>
      <JsonLd data={profissionalPageJsonLdGraph()} />
      <HomeLandingHorizontalExperience
        hero={<HomeLandingHero variant="panel" />}
      />
    </>
  );
}
