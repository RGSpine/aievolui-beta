import { Stack } from "expo-router";
import { useMobileTheme } from "@/lib/use-mobile-theme";

export default function ChatLayout() {
  const theme = useMobileTheme();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.background },
        headerTintColor: theme.foreground,
        contentStyle: { backgroundColor: theme.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Ester" }} />
      <Stack.Screen name="recommendations" options={{ title: "Indicações" }} />
      <Stack.Screen name="[patientId]" options={{ title: "Conversa" }} />
    </Stack>
  );
}
