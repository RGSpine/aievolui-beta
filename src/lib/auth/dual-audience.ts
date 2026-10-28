import { prisma } from "@/lib/prisma";

/**
 * Troca Mapa ↔ Consultório só quando a mesma sessão Supabase
 * tem conta profissional e login de paciente (Mapa de Saúde).
 * Ficha clínica sem `authUserId` não conta como login de paciente.
 */
export function canOfferAudienceSwitch(input: {
  hasProfessionalAccount: boolean;
  hasPatientLogin: boolean;
}): boolean {
  return input.hasProfessionalAccount && input.hasPatientLogin;
}

export async function hasProfessionalAccount(
  authUserId: string,
  email: string | null | undefined,
): Promise<boolean> {
  const normalized = email?.trim();
  const row = await prisma.user.findFirst({
    where: {
      OR: [
        { authUserId },
        ...(normalized
          ? [{ email: { equals: normalized, mode: "insensitive" as const } }]
          : []),
      ],
    },
    select: { id: true },
  });
  return Boolean(row);
}

export async function hasPatientLogin(authUserId: string): Promise<boolean> {
  const row = await prisma.patient.findUnique({
    where: { authUserId },
    select: { id: true },
  });
  return Boolean(row);
}
