import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SITE_NAME } from "@/lib/seo/site-config";
import { getHealthCareProfiles } from "@/app/actions/b2c-health";
import {
  ensureB2cPatientAndPrimaryProfile,
  getB2cAuthUser,
} from "@/lib/b2c/patient-session";
import { HealthCareProfiles } from "@/components/b2c/HealthCareProfiles";
import { PatientMapChrome } from "@/components/b2c/PatientMapChrome";

export const metadata: Metadata = {
  title: `Meu perfil · ${SITE_NAME}`,
  description: "Dados, convênio, tratamentos e dependentes do Mapa de Saúde.",
};

export default async function MapaSaudePerfilPage() {
  const authUser = await getB2cAuthUser();
  if (!authUser) {
    redirect("/paciente/login?redirect=/mapa-saude/perfil");
  }
  await ensureB2cPatientAndPrimaryProfile(authUser);
  const profiles = await getHealthCareProfiles();
  if (!profiles.success) {
    redirect("/paciente/login?redirect=/mapa-saude/perfil");
  }

  return (
    <PatientMapChrome>
      <HealthCareProfiles {...profiles.data} />
    </PatientMapChrome>
  );
}
