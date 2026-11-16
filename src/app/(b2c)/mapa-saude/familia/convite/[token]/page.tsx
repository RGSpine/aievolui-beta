import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/seo/site-config";
import { getB2cAuthUser } from "@/lib/b2c/patient-session";
import { PatientMapChrome } from "@/components/b2c/PatientMapChrome";
import { AcceptFamilyInviteCard } from "@/components/b2c/AcceptFamilyInviteCard";

export const metadata: Metadata = {
  title: `Convite de cuidado · ${SITE_NAME}`,
  description: "Aceite o convite para cuidar de um perfil de saúde em família.",
};

export default async function AcceptFamilyInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const authUser = await getB2cAuthUser();
  const loginHref = `/paciente/login?redirect=${encodeURIComponent(
    `/mapa-saude/familia/convite/${token}`,
  )}`;

  return (
    <PatientMapChrome>
      <div className="mx-auto w-full max-w-xl px-4 py-10 sm:px-6">
        <AcceptFamilyInviteCard
          token={token}
          isAuthenticated={Boolean(authUser)}
          loginHref={loginHref}
        />
      </div>
    </PatientMapChrome>
  );
}
