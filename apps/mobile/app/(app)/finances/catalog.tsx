import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, type Href } from "expo-router";
import {
  ApiClientError,
  deleteFinanceService,
  fetchFinanceServices,
  saveFinanceService,
  type FinanceService,
} from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

function brl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function parseReais(raw: string): number | null {
  const normalized = raw.trim().replace(/\./g, "").replace(",", ".");
  if (!normalized) return 0;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

export default function FinanceCatalogScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [services, setServices] = useState<FinanceService[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [billingMode, setBillingMode] = useState<"SESSION" | "MONTHLY">("SESSION");
  const [editorOpen, setEditorOpen] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const data = await fetchFinanceServices();
      setServices(data.services);
      setIsAdmin(data.access.role === "ADMIN");
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      if (e instanceof ApiClientError && e.code === "PLAN_REQUIRED") {
        router.replace("/(app)/finances" as Href);
        return;
      }
      setError(e instanceof Error ? e.message : "Não foi possível abrir o catálogo.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setEditingId(null);
    setName("");
    setDescription("");
    setPrice("");
    setBillingMode("SESSION");
    setEditorOpen(true);
  }

  function openEdit(service: FinanceService) {
    setEditingId(service.id);
    setName(service.name);
    setDescription(service.description ?? "");
    setPrice((service.defaultPriceCents / 100).toLocaleString("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }));
    setBillingMode(service.billingMode === "MONTHLY" ? "MONTHLY" : "SESSION");
    setEditorOpen(true);
  }

  async function save() {
    const defaultPriceCents = parseReais(price);
    if (!name.trim()) {
      setError("Informe o nome do serviço.");
      return;
    }
    if (defaultPriceCents == null) {
      setError("Informe um preço válido.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveFinanceService({
        id: editingId ?? undefined,
        name: name.trim(),
        description: description.trim() || undefined,
        defaultPriceCents,
        billingMode,
        active: true,
      });
      setEditorOpen(false);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(service: FinanceService) {
    setBusy(true);
    setError(null);
    try {
      await saveFinanceService({
        id: service.id,
        name: service.name,
        description: service.description ?? undefined,
        defaultPriceCents: service.defaultPriceCents,
        billingMode: service.billingMode,
        active: !service.active,
      });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível atualizar.");
    } finally {
      setBusy(false);
    }
  }

  function confirmDelete(service: FinanceService) {
    Alert.alert("Excluir serviço", `Remover “${service.name}” do catálogo?`, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Excluir",
        style: "destructive",
        onPress: () => {
          void (async () => {
            setBusy(true);
            setError(null);
            try {
              await deleteFinanceService(service.id);
              await load();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Não foi possível excluir.");
            } finally {
              setBusy(false);
            }
          })();
        },
      },
    ]);
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.hint}>
        Preços usados em vendas, na agenda e como valor padrão nas entradas.
        {isAdmin ? "" : " Seu perfil só consulta o catálogo."}
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {isAdmin ? (
        <Pressable style={styles.primary} disabled={busy} onPress={openCreate}>
          <Text style={styles.primaryText}>Novo serviço</Text>
        </Pressable>
      ) : null}

      {editorOpen && isAdmin ? (
        <View style={styles.editor}>
          <Text style={styles.section}>{editingId ? "Editar serviço" : "Novo serviço"}</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Nome"
            placeholderTextColor={theme.mutedForeground}
          />
          <TextInput
            style={styles.input}
            value={description}
            onChangeText={setDescription}
            placeholder="Descrição (opcional)"
            placeholderTextColor={theme.mutedForeground}
          />
          <TextInput
            style={styles.input}
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            placeholder="Preço em reais"
            placeholderTextColor={theme.mutedForeground}
          />
          <View style={styles.row}>
            <Pressable
              style={billingMode === "SESSION" ? styles.chipOn : styles.chip}
              onPress={() => setBillingMode("SESSION")}
            >
              <Text style={billingMode === "SESSION" ? styles.chipTextOn : styles.chipText}>Por sessão</Text>
            </Pressable>
            <Pressable
              style={billingMode === "MONTHLY" ? styles.chipOn : styles.chip}
              onPress={() => setBillingMode("MONTHLY")}
            >
              <Text style={billingMode === "MONTHLY" ? styles.chipTextOn : styles.chipText}>Mensal</Text>
            </Pressable>
          </View>
          <View style={styles.row}>
            <Pressable style={styles.secondary} disabled={busy} onPress={() => setEditorOpen(false)}>
              <Text style={styles.secondaryText}>Cancelar</Text>
            </Pressable>
            <Pressable style={styles.primary} disabled={busy} onPress={() => void save()}>
              <Text style={styles.primaryText}>{busy ? "Salvando…" : "Salvar"}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {services.length === 0 ? <Text style={styles.muted}>Nenhum serviço cadastrado.</Text> : null}
      {services.map((service) => (
        <View key={service.id} style={[styles.card, !service.active && styles.cardInactive]}>
          <Text style={styles.cardTitle}>{service.name}</Text>
          <Text style={styles.money}>{brl(service.defaultPriceCents)}</Text>
          <Text style={styles.muted}>
            {service.billingMode === "MONTHLY" ? "Mensal" : "Por sessão"}
            {service.active ? "" : " · inativo"}
            {service.serviceSpaceName ? ` · ${service.serviceSpaceName}` : ""}
          </Text>
          {service.description ? <Text style={styles.body}>{service.description}</Text> : null}
          {isAdmin ? (
            <View style={styles.row}>
              <Pressable style={styles.secondary} disabled={busy} onPress={() => openEdit(service)}>
                <Text style={styles.secondaryText}>Editar</Text>
              </Pressable>
              <Pressable style={styles.secondary} disabled={busy} onPress={() => void toggleActive(service)}>
                <Text style={styles.secondaryText}>{service.active ? "Desativar" : "Ativar"}</Text>
              </Pressable>
              <Pressable style={styles.danger} disabled={busy} onPress={() => confirmDelete(service)}>
                <Text style={styles.dangerText}>Excluir</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 10, paddingBottom: 40 },
    center: {
      flex: 1,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: t.background,
    },
    hint: { color: t.mutedForeground, fontSize: 13, lineHeight: 18 },
    section: { fontSize: 16, fontWeight: "700" as const, color: t.foreground },
    muted: { color: t.mutedForeground, fontSize: 13 },
    body: { color: t.foreground, fontSize: 14, lineHeight: 20 },
    error: { color: t.destructive },
    money: { color: t.foreground, fontSize: 18, fontWeight: "800" as const },
    row: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 8 },
    editor: {
      backgroundColor: t.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      padding: 12,
      gap: 8,
    },
    card: {
      backgroundColor: t.card,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: t.border,
      gap: 4,
    },
    cardInactive: { opacity: 0.65 },
    cardTitle: { color: t.foreground, fontWeight: "700" as const, fontSize: 16 },
    input: {
      backgroundColor: t.background,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      color: t.foreground,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 12,
      fontSize: 16,
    },
    chip: {
      borderRadius: 999,
      borderWidth: 1,
      borderColor: t.border,
      paddingHorizontal: 12,
      minHeight: 36,
      justifyContent: "center" as const,
      backgroundColor: t.background,
    },
    chipOn: {
      borderRadius: 999,
      paddingHorizontal: 12,
      minHeight: 36,
      justifyContent: "center" as const,
      backgroundColor: t.primary,
    },
    chipText: { color: t.foreground, fontSize: 13, fontWeight: "700" as const },
    chipTextOn: { color: t.primaryForeground, fontSize: 13, fontWeight: "700" as const },
    primary: {
      flexGrow: 1,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      paddingHorizontal: 12,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
    secondary: {
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.border,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 12,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: t.card,
    },
    secondaryText: { color: t.foreground, fontWeight: "700" as const },
    danger: {
      borderRadius: 10,
      borderWidth: 1,
      borderColor: t.destructive,
      minHeight: clinicalCalmTouch.minSizePx,
      paddingHorizontal: 12,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: t.card,
    },
    dangerText: { color: t.destructive, fontWeight: "700" as const },
  };
}
