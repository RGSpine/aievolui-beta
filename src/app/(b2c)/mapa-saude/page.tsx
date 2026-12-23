import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SITE_NAME } from "@/lib/seo/site-config";
import {
  ensureB2cPatientAndPrimaryProfile,
  getB2cAuthUser,
} from "@/lib/b2c/patient-session";
import { getPatientMapHome } from "@/app/actions/b2c-health";
import { HealthMapHome } from "@/components/b2c/HealthMapHome";
import { PatientMapChrome } from "@/components/b2c/PatientMapChrome";
import { ConsentGate } from "@/components/b2c/ConsentGate";

export const metadata: Metadata = {
  title: `Mapa de Saúde · ${SITE_NAME}`,
  description:
    "Funções do Mapa de Saúde: consultas, estado, agenda, relatos e assistente.",
};

type Props = {
  searchParams?: Promise<{ agendado?: string; slot?: string }>;
};

export default async function MapaSaudePage({ searchParams }: Props) {
  const authUser = await getB2cAuthUser();
  if (!authUser) {
    redirect("/paciente/login?redirect=/mapa-saude");
  }

  const params = searchParams ? await searchParams : {};
  if (params.agendado === "1") {
    const slot = params.slot ? `&slot=${encodeURIComponent(params.slot)}` : "";
    redirect(`/mapa-saude/agenda?agendado=1${slot}`);
  }

  await ensureB2cPatientAndPrimaryProfile(authUser);
  const home = await getPatientMapHome();
  if (!home.success) {
    redirect("/paciente/login?redirect=/mapa-saude");
  }

  return (
    <PatientMapChrome>
      {/* LGPD art. 11, I: sem consentimento para tratar dados de saúde, o Mapa
          de Saúde não é utilizável. O bloco some sozinho quando tudo está
          consentido na versão vigente do texto. */}
      <div className="mb-4">
        <ConsentGate mode="blocking" />
      </div>
      <HealthMapHome {...home.data} />
    </PatientMapChrome>
  );
}
