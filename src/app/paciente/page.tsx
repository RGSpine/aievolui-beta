import type { Metadata } from "next";
import { PatientAudienceLanding } from "@/components/landing/PatientAudienceLanding";
import { JsonLd } from "@/components/seo/JsonLd";
import { pacientePageJsonLdGraph } from "@/lib/seo/structured-data";
import { SITE_NAME } from "@/lib/seo/site-config";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: `${SITE_NAME} para pacientes`,
  description:
    "Mapa de Saúde, exames traduzidos e horários com desconto perto de você.",
  alternates: { canonical: "/paciente" },
};

export default function PacienteLandingPage() {
  return (
    <>
      <JsonLd data={pacientePageJsonLdGraph()} />
      <PatientAudienceLanding />
    </>
  );
}
