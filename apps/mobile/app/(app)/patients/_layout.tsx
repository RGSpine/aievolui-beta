import { Stack } from "expo-router";
import { useMobileTheme } from "@/lib/use-mobile-theme";

export default function PatientsLayout() {
  const theme = useMobileTheme();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.background },
        headerTintColor: theme.foreground,
      }}
    />
  );
}
