import * as SecureStore from "expo-secure-store";

/**
 * "Lembrar-me" só do e-mail (nunca a senha em texto claro no dispositivo).
 * Espelha a web, mas com menos retenção por LGPD.
 */
const REMEMBER_KEY = "aievolui-remember-email";

export async function getRememberedEmail(): Promise<string | null> {
  return SecureStore.getItemAsync(REMEMBER_KEY).catch(() => null);
}

export async function setRememberedEmail(email: string | null): Promise<void> {
  try {
    if (!email) {
      await SecureStore.deleteItemAsync(REMEMBER_KEY);
      return;
    }
    await SecureStore.setItemAsync(REMEMBER_KEY, email.trim().toLowerCase());
  } catch {
    // storage indisponível — não bloqueia o login
  }
}
