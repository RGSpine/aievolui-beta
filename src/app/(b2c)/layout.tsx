import type { ReactNode } from "react";
import { getB2cAuthUser } from "@/lib/b2c/patient-session";
import { B2cAppHeader } from "@/components/b2c/B2cAppHeader";
import {
  canOfferAudienceSwitch,
  hasPatientLogin,
  hasProfessionalAccount,
} from "@/lib/auth/dual-audience";

/**
 * Shell B2C — Mapa de Saúde + vitrine do paciente.
 * Sem sidebar clínica, sem evolução/IA, sem chrome de `/dashboard` (B2B).
 */
export default async function B2cLayout({ children }: { children: ReactNode }) {
  const authUser = await getB2cAuthUser();
  const signedIn = Boolean(authUser);
  const showProfessionalSwitch = authUser
    ? canOfferAudienceSwitch({
        hasProfessionalAccount: await hasProfessionalAccount(
          authUser.id,
          authUser.email,
        ),
        hasPatientLogin: await hasPatientLogin(authUser.id),
      })
    : false;

  return (
    <div data-audience="b2c" className="min-h-screen bg-background text-foreground">
      <B2cAppHeader
        signedIn={signedIn}
        showProfessionalSwitch={showProfessionalSwitch}
      />
      <main className="px-4 py-6 safe-area-pb">{children}</main>
    </div>
  );
}
