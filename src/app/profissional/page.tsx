import type { Metadata } from "next";
import { HomeLandingHorizontalExperience } from "@/components/landing/HomeLandingHorizontalExperience";
import { HomeLandingHero } from "@/components/landing/HomeLandingHero";
import { JsonLd } from "@/components/seo/JsonLd";
import { SeoQuestionBlock } from "@/components/seo/SeoQuestionBlock";
import { profissionalPageJsonLdGraph } from "@/lib/seo/structured-data";
import { SITE_URL } from "@/lib/seo/site-config";

/** Landing do profissional (antiga home). */
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: {
    absolute: "Automações clínicas para profissionais | AI.Evolui",
  },
  description:
    "Copiloto de saúde no consultório: evoluções, agenda, documentos e financeiro — conectado ao Mapa de Saúde e à marcação de consultas dos pacientes.",
  alternates: { canonical: "/profissional" },
  openGraph: {
    title: "Automações clínicas para profissionais | AI.Evolui",
    description:
      "Assistente de saúde para profissionais, conectado aos pacientes: burocracia clínica automatizada e agenda ligada ao Mapa de Saúde.",
    url: `${SITE_URL}/profissional`,
  },
};

export default function ProfissionalLandingPage() {
  return (
    <>
      <JsonLd data={profissionalPageJsonLdGraph()} />
      <HomeLandingHorizontalExperience
        hero={<HomeLandingHero variant="panel" />}
      />
      <SeoQuestionBlock audience="profissional" />
    </>
  );
}
