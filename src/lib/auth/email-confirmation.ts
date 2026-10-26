/** Supabase devolve esta mensagem quando a senha confere e o e-mail ainda não foi confirmado. */
export function isUnconfirmedEmailError(message: string): boolean {
  return /email not confirmed/i.test(message);
}
