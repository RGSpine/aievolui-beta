/**
 * Portabilidade (LGPD art. 18): só o TITULAR (owner) exporta o perfil.
 * Membros com VIEW (cuidador/observador) não exportam dados de outra pessoa.
 *
 * Isolado em módulo puro para teste de segurança sem `server-only`.
 */
export function canExportProfile(
  access: { isOwner?: boolean } | null | undefined,
): boolean {
  return Boolean(access && access.isOwner === true);
}

export const EXPORT_OWNER_ONLY_ERROR =
  "Apenas o titular do perfil pode exportar os dados.";
