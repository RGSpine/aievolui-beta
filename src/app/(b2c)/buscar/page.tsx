import type { Metadata } from "next";
import { PatientSearchHome } from "@/components/b2c/PatientSearchHome";
import { SITE_NAME } from "@/lib/seo/site-config";

export const metadata: Metadata = {
  title: `Buscar horários · ${SITE_NAME}`,
  description:
    "Encontre profissionais próximos e horários com desconto de ociosidade.",
};

export default function BuscarPage() {
  return <PatientSearchHome />;
}
