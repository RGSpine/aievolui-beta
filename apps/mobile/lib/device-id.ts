import * as SecureStore from "expo-secure-store";

const STORAGE_KEY = "aievolui_device_id";

function randomDeviceId(): string {
  return `mob_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export async function getOrCreateDeviceId(): Promise<string> {
  const stored = (await SecureStore.getItemAsync(STORAGE_KEY))?.trim();
  if (stored) return stored;
  const next = randomDeviceId();
  await SecureStore.setItemAsync(STORAGE_KEY, next);
  return next;
}

export async function clearDeviceId(): Promise<void> {
  await SecureStore.deleteItemAsync(STORAGE_KEY);
}
