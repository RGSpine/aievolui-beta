import { z } from "zod";

/**
 * Escopos de acesso a um perfil de saúde (genérico, serve para qualquer
 * ciclo de vida). Sempre inclui VIEW; os demais são opt-in.
 */
export const PROFILE_SCOPES = [
  "VIEW",
  "LOG_JOURNAL",
  "CHECKIN",
  "INTAKE",
  "SHARE_PROFESSIONAL",
  "MANAGE_MEMBERS",
] as const;

export type ProfileScope = (typeof PROFILE_SCOPES)[number];

export const profileScopeSchema = z.enum(PROFILE_SCOPES);

export const profileMemberRoleSchema = z.enum([
  "OWNER",
  "GUARDIAN",
  "CAREGIVER",
  "VIEWER",
]);
export type ProfileMemberRole = z.infer<typeof profileMemberRoleSchema>;

export const profileMemberStatusSchema = z.enum([
  "INVITED",
  "ACTIVE",
  "REVOKED",
]);
export type ProfileMemberStatus = z.infer<typeof profileMemberStatusSchema>;

export const PROFILE_ROLE_LABELS: Record<ProfileMemberRole, string> = {
  OWNER: "Titular",
  GUARDIAN: "Responsável",
  CAREGIVER: "Cuidador",
  VIEWER: "Observador",
};

export const PROFILE_SCOPE_LABELS: Record<ProfileScope, string> = {
  VIEW: "Ver o mapa",
  LOG_JOURNAL: "Registrar relatos",
  CHECKIN: "Responder check-in",
  INTAKE: "Gravar consulta / exames",
  SHARE_PROFESSIONAL: "Compartilhar com profissionais",
  MANAGE_MEMBERS: "Gerenciar cuidadores",
};

/** Escopos padrão por papel quando o convidante não escolhe. */
export const DEFAULT_SCOPES_BY_ROLE: Record<ProfileMemberRole, ProfileScope[]> = {
  OWNER: [...PROFILE_SCOPES],
  GUARDIAN: [
    "VIEW",
    "LOG_JOURNAL",
    "CHECKIN",
    "INTAKE",
    "SHARE_PROFESSIONAL",
    "MANAGE_MEMBERS",
  ],
  CAREGIVER: ["VIEW", "LOG_JOURNAL", "CHECKIN", "INTAKE"],
  VIEWER: ["VIEW"],
};

export function scopesForRole(role: ProfileMemberRole): ProfileScope[] {
  return DEFAULT_SCOPES_BY_ROLE[role] ?? ["VIEW"];
}

/** Normaliza lista de escopos: sempre deduplicada e contendo VIEW. */
export function normalizeScopes(input: unknown): ProfileScope[] {
  const raw = Array.isArray(input) ? input : [];
  const valid = raw.filter(
    (value): value is ProfileScope =>
      typeof value === "string" &&
      (PROFILE_SCOPES as readonly string[]).includes(value),
  );
  const unique = [...new Set<ProfileScope>(["VIEW", ...valid])];
  return unique.sort(
    (a, b) => PROFILE_SCOPES.indexOf(a) - PROFILE_SCOPES.indexOf(b),
  );
}

export function hasScope(
  scopes: readonly ProfileScope[],
  needed: ProfileScope,
): boolean {
  return scopes.includes(needed);
}

/**
 * Resolve papel + escopos efetivos de um membro.
 *
 * Fallback para o default do papel APENAS quando não há escopos armazenados
 * (linhas legadas / campo ausente). Qualquer lista explícita — inclusive
 * `["VIEW"]` num CAREGIVER — é respeitada como está (sem escalada).
 */
export function resolveMemberRole(row: {
  role: string;
  scopes: unknown;
}): { role: ProfileMemberRole; scopes: ProfileScope[] } {
  const role = row.role as ProfileMemberRole;
  const raw = Array.isArray(row.scopes) ? row.scopes : [];
  const base = raw.length === 0 ? scopesForRole(role) : normalizeScopes(raw);
  return { role, scopes: normalizeScopes(base) };
}

export const inviteProfileMemberSchema = z.object({
  healthProfileId: z.string().min(1),
  email: z.string().email("Informe um e-mail válido.").max(320),
  name: z.string().trim().min(1).max(200).optional(),
  role: profileMemberRoleSchema.exclude(["OWNER"]).default("CAREGIVER"),
  scopes: z.array(profileScopeSchema).max(PROFILE_SCOPES.length).optional(),
  expiresInDays: z.number().int().min(1).max(30).default(7),
});

export const acceptProfileMemberInviteSchema = z.object({
  token: z.string().min(16).max(120),
});

export const updateProfileMemberSchema = z.object({
  healthProfileId: z.string().min(1),
  memberId: z.string().min(1),
  role: profileMemberRoleSchema.exclude(["OWNER"]).optional(),
  scopes: z.array(profileScopeSchema).max(PROFILE_SCOPES.length).optional(),
});

export const revokeProfileMemberSchema = z.object({
  healthProfileId: z.string().min(1),
  memberId: z.string().min(1),
});

export const setActiveProfileMemberSchema = z.object({
  healthProfileId: z.string().min(1),
});

/**
 * Normaliza e-mail para comparação (trim + lowercase).
 * Vive em `schemas.ts` (sem `node:crypto`) para poder ser importado por
 * client components.
 */
export function normalizeEmail(email: string | null | undefined): string | null {
  const value = email?.trim().toLowerCase() ?? "";
  return value.length > 0 ? value : null;
}
