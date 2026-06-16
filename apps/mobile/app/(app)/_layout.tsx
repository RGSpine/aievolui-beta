import { Tabs } from "expo-router";

export default function AppLayout() {
  return (
    <Tabs screenOptions={{ headerShown: true }}>
      <Tabs.Screen name="patients" options={{ title: "Pacientes" }} />
      <Tabs.Screen name="profile" options={{ title: "Conta" }} />
    </Tabs>
  );
}
