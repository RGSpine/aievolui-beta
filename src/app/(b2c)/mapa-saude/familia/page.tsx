import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SITE_NAME } from "@/lib/seo/site-config";
import {
  ensureB2cPatientAndPrimaryProfile,
  getB2cAuthUser,
} from "@/lib/b2c/patient-session";
import {
  canManageMembers,
  listProfileMembers,
  resolveProfileAccess,
} from "@/lib/b2c/profile-access";
import { HealthProfileFamilyPanel } from "@/components/b2c/HealthProfileFamilyPanel";
import { PatientMapChrome } from "@/components/b2c/PatientMapChrome";
import { relationshipLabel } from "@/lib/b2c/active-profile";

export const metadata: Metadata = {
  title: `Família · ${SITE_NAME}`,
  description:
    "Convide pai, mãe ou avós para cuidar do mesmo perfil de saúde com conta própria.",
};

export default async function MapaSaudeFamiliaPage() {
  const authUser = await getB2cAuthUser();
  if (!authUser) {
    redirect("/paciente/login?redirect=/mapa-saude/familia");
  }
  const ctx = await ensureB2cPatientAndPrimaryProfile(authUser);
  const access = await resolveProfileAccess(
    ctx.patientId,
    ctx.healthProfileId,
  );
  if (!access) {
    redirect("/mapa-saude");
  }

  const members = await listProfileMembers(ctx.healthProfileId);
  const canManage = canManageMembers(access);

  return (
    <PatientMapChrome>
      <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
        <header className="mb-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            Família · {relationshipLabel(ctx.activeProfile.relationship)}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground">
            Cuidado compartilhado
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {ctx.activeProfile.isOwner
              ? `Você é o titular do perfil ${ctx.activeProfile.name}.`
              : `Você cuida de ${ctx.activeProfile.name} a convite de ${
                  ctx.activeProfile.ownerName ?? "outra conta"
                } (papel: ${access.role.toLowerCase()}).`}
          </p>
        </header>

        <HealthProfileFamilyPanel
          healthProfileId={ctx.healthProfileId}
          profileName={ctx.activeProfile.name}
          initialMembers={members}
          canManage={canManage}
        />
      </div>
    </PatientMapChrome>
  );
}
