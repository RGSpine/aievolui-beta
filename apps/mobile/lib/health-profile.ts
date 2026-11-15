import * as SecureStore from "expo-secure-store";

const KEY = "aievolui_health_profile_id";

export async function getHealthProfileId(): Promise<string | null> {
  return (await SecureStore.getItemAsync(KEY))?.trim() || null;
}

export async function setHealthProfileId(id: string): Promise<void> {
  await SecureStore.setItemAsync(KEY, id);
}

export async function clearHealthProfileId(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
}
