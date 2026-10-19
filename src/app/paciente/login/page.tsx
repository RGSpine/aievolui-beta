import type { Metadata } from "next";
import { PatientLoginForm } from "@/components/auth/PatientLoginForm";
import { SITE_NAME } from "@/lib/seo/site-config";

export const metadata: Metadata = {
  title: `Entrar — Paciente | ${SITE_NAME}`,
  description: "Acesse seu Mapa de Saúde no AI.Evolui.",
  robots: { index: false, follow: false },
};

export default function PacienteLoginPage() {
  return <PatientLoginForm />;
}
