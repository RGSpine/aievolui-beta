import * as SecureStore from "expo-secure-store";

const ID_KEY = "aievolui-intra-user-id";
const PIN_KEY = "aievolui-intra-user-pin";

export type IntraUserSession = {
  id: string;
  /** Só para ADMIN com PIN — nunca logar. */
  pin?: string;
};

export async function getIntraUserSession(): Promise<IntraUserSession | null> {
  const id = (await SecureStore.getItemAsync(ID_KEY))?.trim();
  if (!id) return null;
  const pin = (await SecureStore.getItemAsync(PIN_KEY))?.trim() || undefined;
  return { id, pin };
}

export async function setIntraUserSession(session: IntraUserSession): Promise<void> {
  await SecureStore.setItemAsync(ID_KEY, session.id);
  if (session.pin) {
    await SecureStore.setItemAsync(PIN_KEY, session.pin);
  } else {
    await SecureStore.deleteItemAsync(PIN_KEY);
  }
}

export async function clearIntraUserSession(): Promise<void> {
  await SecureStore.deleteItemAsync(ID_KEY);
  await SecureStore.deleteItemAsync(PIN_KEY);
}

/** Headers para API v1 (Consultório/Clínica). */
export async function getIntraUserHeaders(): Promise<Record<string, string>> {
  const session = await getIntraUserSession();
  if (!session) return {};
  const headers: Record<string, string> = {
    "X-Intra-User-Id": session.id,
  };
  if (session.pin) {
    headers["X-Intra-User-Pin"] = session.pin;
  }
  return headers;
}
