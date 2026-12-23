import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SITE_NAME } from "@/lib/seo/site-config";
import { getHealthCareProfiles } from "@/app/actions/b2c-health";
import { getMyConsentState } from "@/app/actions/consent";
import {
  ensureB2cPatientAndPrimaryProfile,
  getB2cAuthUser,
} from "@/lib/b2c/patient-session";
import { HealthPrivacyPage } from "@/components/b2c/HealthPrivacyPage";
import { PatientMapChrome } from "@/components/b2c/PatientMapChrome";

export const metadata: Metadata = {
  title: `Privacidade · ${SITE_NAME}`,
  description:
    "Consentimentos, exportação e exclusão dos seus dados de saúde (LGPD).",
};

export default async function MapaSaudePrivacidadePage() {
  const authUser = await getB2cAuthUser();
  if (!authUser) {
    redirect("/paciente/login?redirect=/mapa-saude/privacidade");
  }
  await ensureB2cPatientAndPrimaryProfile(authUser);

  const [profiles, consent] = await Promise.all([
    getHealthCareProfiles(),
    getMyConsentState(),
  ]);
  if (!profiles.success) {
    redirect("/paciente/login?redirect=/mapa-saude/privacidade");
  }

  return (
    <PatientMapChrome>
      <HealthPrivacyPage
        profiles={profiles.data.profiles.map((profile) => ({
          id: profile.id,
          name: profile.name,
          isPrimary: profile.isPrimary,
        }))}
        activeProfileId={profiles.data.activeProfileId}
        accountEmail={profiles.data.email}
        consentInitial={
          consent.success
            ? {
                complete: consent.data.complete,
                missingRequired: consent.data.missingRequired,
                documentVersion: consent.data.documentVersion,
                statuses: consent.data.statuses.map((s) => ({
                  purpose: s.purpose,
                  granted: s.granted,
                  grantedAt:
                    s.grantedAt instanceof Date
                      ? s.grantedAt.toISOString()
                      : s.grantedAt,
                })),
              }
            : null
        }
      />
    </PatientMapChrome>
  );
}
