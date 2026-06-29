import { useMemo } from "react";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useMobileTheme } from "@/lib/use-mobile-theme";

export default function AppLayout() {
  const theme = useMobileTheme();

  const screenOptions = useMemo(
    () => ({
      headerShown: true,
      tabBarActiveTintColor: theme.primary,
      tabBarInactiveTintColor: theme.mutedForeground,
      tabBarStyle: { backgroundColor: theme.card, borderTopColor: theme.border },
      headerStyle: { backgroundColor: theme.card },
      headerTintColor: theme.foreground,
    }),
    [theme],
  );

  return (
    <Tabs screenOptions={screenOptions}>
      <Tabs.Screen
        name="patients"
        options={{
          title: "Pacientes",
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="people-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="agenda"
        options={{
          title: "Agenda",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="evolution"
        options={{
          title: "Evolução",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="mic" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="documents"
        options={{
          title: "Documentos",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="document-text-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Conta",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-circle-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
