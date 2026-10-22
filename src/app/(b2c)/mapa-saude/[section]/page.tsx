import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SITE_NAME } from "@/lib/seo/site-config";
import {
  isPatientMapSectionSlug,
  patientMapSection,
} from "@/lib/b2c/patient-map-sections";
import { HealthMapClient } from "@/components/b2c/HealthMapClient";
import { PatientMapChrome } from "@/components/b2c/PatientMapChrome";
import { loadHealthMapSnapshot } from "@/app/(b2c)/mapa-saude/load-map";

type Props = {
  params: Promise<{ section: string }>;
  searchParams?: Promise<{ agendado?: string; slot?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params;
  if (!isPatientMapSectionSlug(section)) {
    return { title: `Mapa de Saúde · ${SITE_NAME}` };
  }
  const item = patientMapSection(section);
  return { title: `${item.title} · ${SITE_NAME}` };
}

export default async function MapaSaudeSectionPage({ params, searchParams }: Props) {
  const { section } = await params;
  if (!isPatientMapSectionSlug(section)) notFound();

  const snapshot = await loadHealthMapSnapshot(`/mapa-saude/${section}`, section);
  const query = searchParams ? await searchParams : {};

  return (
    <PatientMapChrome>
      <HealthMapClient
        snapshot={snapshot}
        section={section}
        justBooked={section === "agenda" && query.agendado === "1"}
        bookedSlotId={query.slot ?? null}
      />
    </PatientMapChrome>
  );
}
