import type { Metadata } from "next";
import { YieldValueOffers } from "@/components/b2c/YieldValueOffers";
import { getExistingB2cPatientViewer } from "@/lib/b2c/patient-session";
import { SITE_NAME } from "@/lib/seo/site-config";

export const metadata: Metadata = {
  title: `Horários com os melhores valores · ${SITE_NAME}`,
  description:
    "Horários com valor promocional publicados pelos profissionais na Gestão de Rendimento.",
};

export default async function MelhoresValoresPage() {
  const viewer = await getExistingB2cPatientViewer();
  return <YieldValueOffers signedIn={Boolean(viewer)} />;
}
