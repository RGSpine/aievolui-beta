import { redirect } from "next/navigation";
import { getHealthMapSnapshot } from "@/app/actions/b2c-health";
import type { PatientMapSectionSlug } from "@/lib/b2c/patient-map-sections";
import {
  ensureB2cPatientAndPrimaryProfile,
  getB2cAuthUser,
} from "@/lib/b2c/patient-session";

export async function loadHealthMapSnapshot(
  returnPath: string,
  focus?: PatientMapSectionSlug,
) {
  const authUser = await getB2cAuthUser();
  const login = `/paciente/login?redirect=${encodeURIComponent(returnPath)}`;
  if (!authUser) redirect(login);
  await ensureB2cPatientAndPrimaryProfile(authUser);
  const snapshot = await getHealthMapSnapshot(focus);
  if (!snapshot.success) redirect(login);
  return snapshot.data;
}
