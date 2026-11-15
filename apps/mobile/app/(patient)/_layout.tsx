import { Stack } from "expo-router";
import { useMobileTheme } from "@/lib/use-mobile-theme";

export default function PatientLayout() {
  const theme = useMobileTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.background },
        headerTintColor: theme.foreground,
        contentStyle: { backgroundColor: theme.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Mapa de Saúde" }} />
      <Stack.Screen name="section/[slug]" options={{ title: "Mapa" }} />
      <Stack.Screen name="vitrine" options={{ title: "Vitrine" }} />
      <Stack.Screen name="account" options={{ title: "Conta" }} />
    </Stack>
  );
}
