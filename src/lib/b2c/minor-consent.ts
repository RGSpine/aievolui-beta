/**
 * Consentimento de dados de menores (LGPD art. 14).
 * Regras puras: idade, quem é o responsável e se precisa de consentimento
 * explícito para compartilhar com profissional ou segundo cuidador.
 */

const MINOR_AGE_YEARS = 18;
const GUARDIANSHIP_CONSENT_AGE_YEARS = 12;

export function ageInYears(
  dateOfBirth: Date | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!dateOfBirth || Number.isNaN(dateOfBirth.getTime())) return null;
  let years = now.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < dateOfBirth.getUTCMonth() ||
    (now.getUTCMonth() === dateOfBirth.getUTCMonth() &&
      now.getUTCDate() < dateOfBirth.getUTCDate());
  if (beforeBirthday) years -= 1;
  return Math.max(0, years);
}

export function isMinor(
  dateOfBirth: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  const age = ageInYears(dateOfBirth, now);
  return age != null && age < MINOR_AGE_YEARS;
}

/**
 * Precisa de consentimento explícito do responsável?
 * Sim para menores de 18; obrigatório e destacado abaixo de 12 anos.
 */
export function requiresGuardianConsent(
  dateOfBirth: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  return isMinor(dateOfBirth, now);
}

/** Menor de 12 anos: consentimento só pelo responsável legal (art. 14 §1º). */
export function requiresStrictGuardianConsent(
  dateOfBirth: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  const age = ageInYears(dateOfBirth, now);
  return age != null && age < GUARDIANSHIP_CONSENT_AGE_YEARS;
}

export type SharingConsentCheck =
  | { ok: true; requiresConsent: boolean }
  | { ok: false; error: string };

/**
 * Verifica se o compartilhamento pode prosseguir.
 * `isOwnerOrGuardian`: quem compartilha é o titular do perfil ou responsável.
 * `consentGiven`: o checkbox de consentimento foi marcado nesta ação.
 */
export function checkSharingConsent(params: {
  dateOfBirth: Date | null | undefined;
  relationship: string | null | undefined;
  isOwnerOrGuardian: boolean;
  consentGiven: boolean;
  now?: Date;
}): SharingConsentCheck {
  const minor = requiresGuardianConsent(params.dateOfBirth, params.now);
  if (!minor) return { ok: true, requiresConsent: false };

  if (!params.isOwnerOrGuardian) {
    return {
      ok: false,
      error:
        "Os dados deste perfil são de um menor. Somente o responsável cadastrado pode compartilhá-los.",
    };
  }
  if (!params.consentGiven) {
    return {
      ok: false,
      error:
        "Para dados de menor de idade é necessário confirmar o consentimento do responsável (LGPD art. 14).",
    };
  }
  return { ok: true, requiresConsent: true };
}

export const MINOR_CONSENT_COPY =
  "Este perfil é de uma pessoa menor de idade. Ao continuar, você declara ser o responsável legal e autoriza o compartilhamento destes dados com o profissional escolhido, nos termos da LGPD (art. 14).";

export { MINOR_AGE_YEARS, GUARDIANSHIP_CONSENT_AGE_YEARS };
