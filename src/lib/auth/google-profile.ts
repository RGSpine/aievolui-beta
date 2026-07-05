/** Perfil profissional mínimo exigido antes de usar o dashboard. */
export function isProfessionalProfileComplete(user: {
  profession: string | null;
  councilType: string | null;
  councilNumber: string | null;
}): boolean {
  if (!user.profession?.trim() || !user.councilType?.trim()) return false;
  if (user.profession === "Estudante") return true;
  return Boolean(user.councilNumber?.trim());
}

export function googleDisplayName(metadata: Record<string, unknown> | undefined): string | null {
  if (!metadata) return null;
  for (const key of ["full_name", "name", "display_name"]) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function googleAvatarUrl(metadata: Record<string, unknown> | undefined): string | null {
  if (!metadata) return null;
  for (const key of ["avatar_url", "picture"]) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}
