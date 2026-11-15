import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { activateKeepAwakeAsync } from "expo-keep-awake";

export default function RootLayout() {
  useEffect(() => {
    // Expo Go / AV podem rejeitar keep-awake — nunca deixar promise não tratada.
    void activateKeepAwakeAsync("aievolui-root").catch(() => undefined);
  }, []);

  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(app)" />
        <Stack.Screen name="(patient)" />
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}
