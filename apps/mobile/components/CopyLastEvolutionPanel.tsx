import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { ApiClientError, fetchLastEvolutionCopy, type EvolutionCopyDraft } from "@/lib/api-client";

type Props = {
  patientId: string | null;
  autoApply?: boolean;
  onApply: (content: string) => void;
};

export function CopyLastEvolutionPanel({ patientId, autoApply = false, onApply }: Props) {
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<EvolutionCopyDraft | null>(null);
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        onApply(next.content);
        setApplied(true);
      }
    } catch (e) {
      setDraft(null);
      setError(e instanceof ApiClientError ? e.message : "Erro ao carregar última evolução.");
    } finally {
      setLoading(false);
    }
  }, [patientId, autoApply, onApply]);

  useEffect(() => {
    setApplied(false);
    void loadDraft();
  }, [loadDraft]);

  if (!patientId) return null;

  if (loading) {
    return (
      <View style={styles.wrap}>
        <ActivityIndicator color="#a78bfa" />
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
        <Pressable
          style={styles.btn}
          onPress={() => {
            onApply(draft.content);
            setApplied(true);
          }}
        >
          <Text style={styles.btnText}>Usar como base (mesclar na gravação)</Text>
        </Pressable>
      ) : (
        <Text style={styles.applied}>Base carregada — grave o que mudou hoje.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: "#2e1065",
    borderRadius: 10,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: "#5b21b6",
  },
  title: { color: "#e9d5ff", fontWeight: "700", fontSize: 14 },
  meta: { color: "#c4b5fd", fontSize: 12 },
  preview: { color: "#ddd6fe", fontSize: 13, lineHeight: 18 },
  btn: {
    marginTop: 4,
    backgroundColor: "#7c3aed",
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  applied: { color: "#bbf7d0", fontSize: 12, fontWeight: "600" },
  error: { color: "#fca5a5", fontSize: 12 },
});
