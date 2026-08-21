import type { Metadata } from "next";
import type { ReactNode } from "react";
import { JsonLd } from "@/components/seo/JsonLd";
import { planosPageJsonLdGraph } from "@/lib/seo/structured-data";
import { SITE_NAME } from "@/lib/seo/site-config";

export const metadata: Metadata = {
  title: "Planos e Preços",
  description:
    "Planos do AI.Evolui para profissionais de saúde e clínicas: Básico, Profissional, Premium, Consultório e Clínica. Teste grátis por 14 dias.",
  alternates: {
    canonical: "https://www.aievolui.com.br/planos",
  },
  openGraph: {
    title: `Planos e Preços | ${SITE_NAME}`,
    description:
      "Compare planos com evolução clínica por áudio, agenda inteligente, assistente financeiro e documentos com IA.",
    url: "https://www.aievolui.com.br/planos",
  },
};

export default function PlanosLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <JsonLd data={planosPageJsonLdGraph()} />
      {children}
    </>
  );
}
