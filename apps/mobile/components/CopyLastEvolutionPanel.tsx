import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";
import { ApiClientError, fetchLastEvolutionCopy, type EvolutionCopyDraft } from "@/lib/api-client";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

type Props = {
  patientId: string | null;
  autoApply?: boolean;
  /**
   * Paridade com o painel web: se já há texto/base carregada, confirma antes de substituir
   * (exceto autoApply silencioso via ?copyLast=1).
   */
  hasExistingText?: boolean;
  /** Aplica rascunho completo (texto + artefactos quando presentes). */
  onApply: (draft: EvolutionCopyDraft) => void;
};

export function CopyLastEvolutionPanel({
  patientId,
  autoApply = false,
  hasExistingText = false,
  onApply,
}: Props) {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<EvolutionCopyDraft | null>(null);
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyDraft = useCallback(
    (next: EvolutionCopyDraft, silent = false) => {
      const run = () => {
        onApply(next);
        setApplied(true);
      };
      if (hasExistingText && !silent) {
        Alert.alert(
          "Substituir base?",
          "Substituir o texto atual e as orientações / pontos de ação / medicamentos pela última evolução? Você poderá gravar áudio em seguida para a IA mesclar as alterações.",
          [
            { text: "Cancelar", style: "cancel" },
            { text: "Substituir", style: "destructive", onPress: run },
          ],
        );
        return;
      }
      run();
    },
    [hasExistingText, onApply],
  );

  const loadDraft = useCallback(async () => {
    if (!patientId) {
      setDraft(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await fetchLastEvolutionCopy(patientId);
      setDraft(next);
      if (autoApply && next) {
        applyDraft(next, true);
      }
    } catch (e) {
      setDraft(null);
      setError(e instanceof ApiClientError ? e.message : "Erro ao carregar última evolução.");
    } finally {
      setLoading(false);
    }
  }, [patientId, autoApply, applyDraft]);

  useEffect(() => {
    setApplied(false);
    void loadDraft();
  }, [loadDraft]);

  if (!patientId) return null;

  if (loading) {
    return (
      <View style={styles.wrap}>
        <ActivityIndicator color={theme.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.wrap}>
        <Text style={styles.error}>{error}</Text>
      </View>
    );
  }

  if (!draft) return null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Continuar da última evolução</Text>
      <Text style={styles.meta}>{draft.dateLabel}</Text>
      <Text style={styles.preview} numberOfLines={3}>
        {draft.preview}
      </Text>
      {!applied ? (
        <Pressable style={styles.btn} onPress={() => applyDraft(draft)}>
          <Text style={styles.btnText}>Usar como base (mesclar na gravação)</Text>
        </Pressable>
      ) : (
        <Text style={styles.applied}>Base carregada — grave o que mudou hoje.</Text>
      )}
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    wrap: {
      backgroundColor: `${t.primary}20`,
      borderRadius: 10,
      padding: 12,
      gap: 6,
      borderWidth: 1,
      borderColor: t.primary,
    },
    title: { color: t.foreground, fontWeight: "700" as const, fontSize: 14 },
    meta: { color: t.clinical, fontSize: 12 },
    preview: { color: t.mutedForeground, fontSize: 13, lineHeight: 18 },
    btn: {
      marginTop: 4,
      backgroundColor: t.primary,
      borderRadius: 8,
      paddingVertical: 10,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    btnText: { color: t.primaryForeground, fontWeight: "700" as const, fontSize: 13 },
    applied: { color: t.success, fontSize: 12, fontWeight: "600" as const },
    error: { color: t.destructive, fontSize: 12 },
  };
}
