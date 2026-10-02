import type { Metadata } from "next";
import { Suspense } from "react";
import { PatientSignupForm } from "@/components/b2c/PatientSignupForm";
import { SITE_NAME } from "@/lib/seo/site-config";

export const metadata: Metadata = {
  title: `Cadastro do paciente · ${SITE_NAME}`,
  description: "Crie sua conta para reservar horários no marketplace.",
};

export default function CadastroPacientePage() {
  return (
    <Suspense>
      <PatientSignupForm />
    </Suspense>
  );
}
