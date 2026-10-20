import type { Metadata } from "next";
import { Suspense } from "react";
import { PatientSignupForm } from "@/components/b2c/PatientSignupForm";
import { SITE_NAME } from "@/lib/seo/site-config";

export const metadata: Metadata = {
  title: `Cadastro do paciente · ${SITE_NAME}`,
  description:
    "Crie sua conta de paciente na AI.Evolui para o Mapa de Saúde e a marcação de consultas.",
};

export default function CadastroPacientePage() {
  return (
    <Suspense>
      <PatientSignupForm />
    </Suspense>
  );
}
