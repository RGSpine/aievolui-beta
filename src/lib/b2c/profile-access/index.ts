/**
 * Barrel de `profile-access`.
 *
 * CUIDADO: este arquivo reexporta módulos que usam `node:crypto` (`./token`)
 * e Prisma (`./access`, `./invites`). Ele é **server-only**: um client
 * component que importar daqui puxa `node:crypto` para o bundle e o build
 * quebra ("Module not found: Can't resolve 'node:crypto'").
 *
 * Em client components, importe sempre dos módulos específicos:
 *   - `@/lib/b2c/profile-access/schemas` (puro, sem Node)
 *   - `import type { … } from "@/lib/b2c/profile-access/access"` (type-only)
 */

import "server-only";
export {
  PROFILE_SCOPES,
  PROFILE_ROLE_LABELS,
  PROFILE_SCOPE_LABELS,
  DEFAULT_SCOPES_BY_ROLE,
  profileScopeSchema,
  profileMemberRoleSchema,
  profileMemberStatusSchema,
  inviteProfileMemberSchema,
  acceptProfileMemberInviteSchema,
  updateProfileMemberSchema,
  revokeProfileMemberSchema,
  setActiveProfileMemberSchema,
  scopesForRole,
  normalizeScopes,
  normalizeEmail,
  hasScope,
  type ProfileScope,
  type ProfileMemberRole,
  type ProfileMemberStatus,
} from "./schemas";
export {
  listAccessibleProfiles,
  resolveProfileAccess,
  requireProfileScope,
  canManageMembers,
  listProfileMembers,
  type ProfileAccess,
  type ProfileAccessProfile,
  type ProfileMemberView,
  type ScopeCheck,
} from "./access";
export {
  createProfileMemberInvite,
  acceptProfileInvite,
  updateProfileMember,
  revokeProfileMember,
  listPendingInvitesForEmail,
  type CreateProfileInviteResult,
  type AcceptProfileInviteResult,
} from "./invites";
export {
  generateProfileInviteToken,
  hashProfileInviteToken,
  profileInviteTokenMatches,
} from "./token";
