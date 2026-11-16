import Link from "next/link";
import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  GeoFaqList,
  GeoPageShell,
  GeoRelatedLinks,
} from "@/components/seo/GeoPageSections";
import { guiasPageJsonLdGraph } from "@/lib/seo/structured-data";
import { GEO_HUB, GEO_LAST_REVIEWED } from "@/lib/seo/geo-content";
import { GEO_HUB_META, hubMetadata } from "@/lib/seo/geo-pages";
import { SITE_URL } from "@/lib/seo/site-config";

export const dynamic = "force-static";

export const metadata: Metadata = hubMetadata(SITE_URL);

export default function GuiasPage() {
  return (
    <>
      <JsonLd data={guiasPageJsonLdGraph(GEO_HUB.groups)} />
      <GeoPageShell
        eyebrow={GEO_HUB_META.eyebrow}
        h1={GEO_HUB.headline}
        lead={GEO_HUB.intro}
        lastReviewed={GEO_LAST_REVIEWED}
        cta={
          <div className="grid gap-3 sm:grid-cols-3">
            <GeoQuickLink href="/paciente" label="Sou paciente" hint="Mapa de Saúde" />
            <GeoQuickLink href="/profissional" label="Sou profissional" hint="Consultório com IA" />
            <GeoQuickLink href="/planos" label="Ver planos" hint="14 dias grátis" />
          </div>
        }
      >
        <nav aria-label="Seções de perguntas" className="flex flex-wrap gap-2">
          {GEO_HUB.groups.map((group) => (
            <a
              key={group.id}
              href={`#${group.id}`}
              className="rounded-full border border-border bg-card px-3 py-1.5 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {group.title}
            </a>
          ))}
        </nav>

        {GEO_HUB.groups.map((group) => (
          <section key={group.id} id={group.id} className="scroll-mt-24">
            <GeoFaqList faqs={group.faqs} title={group.title} />
          </section>
        ))}

        <GeoRelatedLinks title="Páginas principais" links={GEO_HUB_META.related} />
      </GeoPageShell>
    </>
  );
}

function GeoQuickLink({ href, label, hint }: { href: string; label: string; hint: string }) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-border bg-card p-4 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="block text-base font-medium">{label}</span>
      <span className="mt-1 block text-sm text-muted-foreground">{hint}</span>
    </Link>
  );
}
