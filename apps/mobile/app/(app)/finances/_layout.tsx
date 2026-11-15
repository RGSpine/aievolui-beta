import { Stack } from "expo-router";
import { useMobileTheme } from "@/lib/use-mobile-theme";

export default function FinancesLayout() {
  const theme = useMobileTheme();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.card },
        headerTintColor: theme.foreground,
        contentStyle: { backgroundColor: theme.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: "Caixa" }} />
      <Stack.Screen name="catalog" options={{ title: "Catálogo" }} />
      <Stack.Screen name="purchases" options={{ title: "Pacotes" }} />
      <Stack.Screen name="recurring" options={{ title: "Despesas fixas" }} />
      <Stack.Screen name="fiscal-export" options={{ title: "Exportação fiscal" }} />
    </Stack>
  );
}
