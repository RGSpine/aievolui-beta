import type { Metadata } from "next";
import { PatientAudienceLanding } from "@/components/landing/PatientAudienceLanding";
import { JsonLd } from "@/components/seo/JsonLd";
import { SeoQuestionBlock } from "@/components/seo/SeoQuestionBlock";
import { pacientePageJsonLdGraph } from "@/lib/seo/structured-data";
import { SITE_URL } from "@/lib/seo/site-config";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Mapa de Saúde e marcação de consultas | AI.Evolui" },
  description:
    "Assistente de saúde para pacientes, conectado aos profissionais: Mapa de Saúde, exames em linguagem clara e marcação de consultas.",
  alternates: { canonical: "/paciente" },
  openGraph: {
    title: "Mapa de Saúde e marcação de consultas | AI.Evolui",
    description:
      "Copiloto de saúde do paciente na AI.Evolui: organize exames e tarefas e marque consulta com profissionais.",
    url: `${SITE_URL}/paciente`,
  },
};

export default function PacienteLandingPage() {
  return (
    <>
      <JsonLd data={pacientePageJsonLdGraph()} />
      <PatientAudienceLanding />
      <SeoQuestionBlock audience="paciente" />
    </>
  );
}
