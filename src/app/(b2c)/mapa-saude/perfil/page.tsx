import type { Metadata } from "next";
import Link from "next/link";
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
      <div className="mx-auto w-full max-w-2xl pb-8">
        <p className="rounded-2xl border border-border bg-card px-4 py-4 text-sm text-muted-foreground shadow-[var(--shadow-elevation-1)] sm:px-5">
          Para gerenciar seus consentimentos, exportar seus dados ou excluir a
          conta, acesse{" "}
          <Link
            href="/mapa-saude/privacidade"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            Privacidade
          </Link>
          .
        </p>
      </div>
    </PatientMapChrome>
  );
}
