/**
 * Guarda pura da confirmação de exclusão de conta B2C (LGPD art. 18, VI).
 *
 * O usuário precisa digitar exatamente o e-mail da conta (case-insensitive,
 * trim) para confirmar. Isolado para teste de segurança sem server-only.
 */
export function normalizeAccountEmailEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

/**
 * Retorna `true` apenas se a confirmação digitada corresponde ao e-mail da
 * conta — e se a conta tem e-mail. Caso contrário `false`.
 */
export function isAccountDeleteConfirmed(
  confirmEmail: string | null | undefined,
  accountEmail: string | null | undefined,
): boolean {
  const account = normalizeAccountEmailEmail(accountEmail);
  if (!account) return false;
  const typed = normalizeAccountEmailEmail(confirmEmail);
  if (!typed) return false;
  return typed === account;
}
