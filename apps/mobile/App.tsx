import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { createMobileSupabaseClient, isSupabaseConfigured } from "./src/lib/supabase";
import { LoginScreen } from "./src/screens/LoginScreen";
import { HomeScreen } from "./src/screens/HomeScreen";

export default function App() {
  const [booting, setBooting] = useState(true);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        if (!isSupabaseConfigured()) {
          if (mounted) setSignedIn(false);
          return;
        }
        const supabase = createMobileSupabaseClient();
        const { data } = await supabase.auth.getSession();
        if (mounted) {
          setSignedIn(Boolean(data.session));
        }
      } catch {
        if (mounted) {
          setSignedIn(false);
        }
      } finally {
        if (mounted) {
          setBooting(false);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  if (booting) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color="#2563eb" />
        <StatusBar style="dark" />
      </View>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      {signedIn ? (
        <HomeScreen onSignedOut={() => setSignedIn(false)} />
      ) : (
        <LoginScreen onSignedIn={() => setSignedIn(true)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#f8fafc",
  },
});
