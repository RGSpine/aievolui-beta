import type { Metadata } from "next";

import { JsonLd } from "@/components/seo/JsonLd";
import {
  GeoCta,
  GeoDecisionGuide,
  GeoDirectAnswer,
  GeoFaqList,
  GeoPageShell,
  GeoRelatedLinks,
  GeoSection,
} from "@/components/seo/GeoPageSections";
import { GEO_LAST_REVIEWED, GEO_PAGE_CONTENT } from "@/lib/seo/geo-content";
import {
  GEO_GUIDE_META,
  type GeoGuideKey,
  geoGuideMetaMetadata,
} from "@/lib/seo/geo-guides-meta";
import { geoArticleJsonLdGraph } from "@/lib/seo/structured-data";
import { SITE_URL } from "@/lib/seo/site-config";

const RELATED = [
  { href: "/guias", label: "Todas as perguntas", hint: "Hub de respostas por tema" },
  { href: "/profissional", label: "Para profissionais", hint: "Automações clínicas" },
  { href: "/paciente", label: "Para pacientes", hint: "Mapa de Saúde" },
  { href: "/planos", label: "Planos", hint: "Preços e trial de 14 dias" },
] as const;

/** Corpo compartilhado das páginas `/guias/*` — server-rendered. */
export function GeoGuidePage({ guide }: { guide: GeoGuideKey }) {
  const page = GEO_GUIDE_META[guide];
  const content = GEO_PAGE_CONTENT[guide];

  return (
    <>
      <JsonLd
        data={geoArticleJsonLdGraph({
          path: page.path,
          title: page.title,
          description: page.description,
          faqs: page.faqs,
          term: page.term,
        })}
      />
      <GeoPageShell
        eyebrow={page.eyebrow}
        h1={page.h1}
        lead={page.lead}
        lastReviewed={GEO_LAST_REVIEWED}
        cta={<GeoCta label="Começar 14 dias grátis" href="/register" />}
      >
        <GeoDirectAnswer>{content.direct}</GeoDirectAnswer>

        {content.audiences.map((audience) => (
          <GeoSection key={audience.title} title={audience.title} items={audience.items} ordered />
        ))}

        <GeoDecisionGuide items={content.decisionGuide} />

        <GeoFaqList faqs={page.faqs} />

        <p className="text-xs leading-relaxed text-muted-foreground">{content.sourcesNote}</p>

        <GeoRelatedLinks links={RELATED} />
      </GeoPageShell>
    </>
  );
}

export function buildGuideMetadata(guide: GeoGuideKey): Metadata {
  return geoGuideMetaMetadata(SITE_URL, guide);
}
