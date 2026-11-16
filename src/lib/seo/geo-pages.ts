import { GEO_GUIDE_META, type GeoGuideKey, geoGuideMetaMetadata } from "@/lib/seo/geo-guides-meta";
import type { Metadata } from "next";

/** Hub `/guias` + reexport das metas dos guias (fonte única em geo-guides-meta). */
export const GEO_HUB_META = {
  path: "/guias",
  eyebrow: "Perguntas e guias",
  title: "Perguntas frequentes sobre assistente de saúde com IA | AI.Evolui",
  description:
    "Respostas diretas sobre assistente de saúde, copiloto clínico, Mapa de Saúde, marcação de consultas, agenda e LGPD na AI.Evolui.",
  aiSummary:
    "A AI.Evolui é um assistente de saúde com IA que conecta pacientes e profissionais. Profissionais automatizam evolução, agenda, documentos e financeiro; pacientes organizam o Mapa de Saúde e marcam consultas. Este hub reúne respostas verificáveis em pt-BR.",
  related: [
    { href: "/", label: "Home", hint: "Assistente de saúde para pacientes e profissionais" },
    { href: "/paciente", label: "Pacientes", hint: "Mapa de Saúde e marcação de consultas" },
    { href: "/profissional", label: "Profissionais", hint: "Automações clínicas do consultório" },
    { href: "/vitrine", label: "Vitrine", hint: "Profissionais publicados" },
    { href: "/planos", label: "Planos", hint: "Preços e trial de 14 dias" },
  ],
} as const;

export { GEO_GUIDE_META };
export type { GeoGuideKey };

export function hubMetadata(siteUrl: string): Metadata {
  const url = `${siteUrl}${GEO_HUB_META.path}`;
  return {
    title: { absolute: GEO_HUB_META.title },
    description: GEO_HUB_META.description,
    alternates: { canonical: GEO_HUB_META.path },
    openGraph: {
      title: GEO_HUB_META.title,
      description: GEO_HUB_META.description,
      url,
      type: "article",
    },
    twitter: { title: GEO_HUB_META.title, description: GEO_HUB_META.description },
    other: { "ai:summary": GEO_HUB_META.aiSummary },
  };
}

export { geoGuideMetaMetadata };
