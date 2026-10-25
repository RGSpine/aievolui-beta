import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SITE_NAME } from "@/lib/seo/site-config";
import { listMapInvitePatients } from "@/app/actions/professional-link";
import { ProfessionalMapInvites } from "@/components/dashboard/ProfessionalMapInvites";

export const metadata: Metadata = {
  title: `Convites pelo WhatsApp · ${SITE_NAME}`,
  description: "Convide pacientes da sua ficha a criar conta e vincular o Mapa de Saúde.",
};

export default async function DashboardVinculosPage() {
  const data = await listMapInvitePatients();
  if (!data.success) redirect("/login?redirect=/dashboard/vinculos");
  return (
    <ProfessionalMapInvites
      professionalName={data.professionalName}
      patients={data.patients}
    />
  );
}
