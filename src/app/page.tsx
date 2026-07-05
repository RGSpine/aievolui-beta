import { HomeLandingHorizontalExperience } from "@/components/landing/HomeLandingHorizontalExperience";
import { HomeLandingHero } from "@/components/landing/HomeLandingHero";
import { JsonLd } from "@/components/seo/JsonLd";
import { homePageJsonLdGraph } from "@/lib/seo/structured-data";

/** Pré-render estático da home — hero e JSON-LD no HTML inicial para crawlers. */
export const dynamic = "force-static";

export default function Home() {
  return (
    <>
      <JsonLd data={homePageJsonLdGraph()} />
      <HomeLandingHorizontalExperience hero={<HomeLandingHero variant="panel" />} />
    </>
  );
}
