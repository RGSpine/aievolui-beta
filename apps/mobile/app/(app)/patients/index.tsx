import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, type Href } from "expo-router";
import { ApiClientError, fetchPatients, type PatientSummary } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function formatDate(iso: string | null): string {
  if (!iso) return "Sem evoluções";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR");
}

export default function PatientsScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredPatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => p.name.toLowerCase().includes(q));
  }, [patients, search]);

  const load = useCallback(async (isRefresh = false) => {
    setError(null);
    if (isRefresh) setRefreshing(true);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      setPatients(await fetchPatients());
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setError(e instanceof Error ? e.message : "Erro ao carregar pacientes.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.search}
        placeholder="Buscar paciente…"
        placeholderTextColor={theme.mutedForeground}
        value={search}
        onChangeText={setSearch}
        autoCapitalize="words"
        autoCorrect={false}
        clearButtonMode="while-editing"
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <FlatList
        data={filteredPatients}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void load(true)} />
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            {search.trim()
              ? "Nenhum paciente encontrado para esta busca."
              : "Nenhum paciente cadastrado. Grave uma evolução na aba Evolução."}
          </Text>
        }
        renderItem={({ item }) => (
          <Pressable
            style={styles.row}
            onPress={() => router.push(`/patients/${item.id}` as Href)}
          >
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.meta}>
              {item.evolutionCount} evolução(ões) · última {formatDate(item.lastEvolutionDate)}
            </Text>
          </Pressable>
        )}
      />
      <Pressable style={styles.fab} onPress={() => router.push("/evolution")}>
        <Text style={styles.fabText}>Nova evolução</Text>
      </Pressable>
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    center: { flex: 1, justifyContent: "center" as const, alignItems: "center" as const },
    search: {
      marginHorizontal: 16,
      marginTop: 8,
      marginBottom: 4,
      backgroundColor: t.card,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 16,
      color: t.foreground,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    error: { color: t.destructive, padding: 16 },
    empty: {
      textAlign: "center" as const,
      color: t.mutedForeground,
      marginTop: 48,
      paddingHorizontal: 24,
    },
    row: {
      padding: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
      gap: 4,
    },
    name: { fontSize: 16, fontWeight: "600" as const, color: t.foreground },
    meta: { fontSize: 13, color: t.mutedForeground },
    fab: {
      margin: 16,
      backgroundColor: t.primary,
      borderRadius: 10,
      padding: 16,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
    },
    fabText: { color: t.primaryForeground, fontWeight: "600" as const },
  };
}
