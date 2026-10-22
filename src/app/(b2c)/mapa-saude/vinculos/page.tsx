import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SITE_NAME } from "@/lib/seo/site-config";
import { getMyProfessionalLinks } from "@/app/actions/professional-link";
import {
  ensureB2cPatientAndPrimaryProfile,
  getB2cAuthUser,
} from "@/lib/b2c/patient-session";
import { ProfessionalLinksPanel } from "@/components/b2c/ProfessionalLinksPanel";
import { PatientMapChrome } from "@/components/b2c/PatientMapChrome";

export const metadata: Metadata = {
  title: `Vinculações · ${SITE_NAME}`,
  description: "Profissionais com quem você escolhe compartilhar informações de saúde.",
};

export default async function MapaSaudeVinculosPage() {
  const authUser = await getB2cAuthUser();
  if (!authUser) {
    redirect("/paciente/login?redirect=/mapa-saude/vinculos");
  }
  await ensureB2cPatientAndPrimaryProfile(authUser);
  const links = await getMyProfessionalLinks();
  if (!links.success) {
    redirect("/paciente/login?redirect=/mapa-saude/vinculos");
  }

  return (
    <PatientMapChrome>
      <ProfessionalLinksPanel links={links.links} />
    </PatientMapChrome>
  );
}
