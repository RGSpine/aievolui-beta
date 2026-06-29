import { Pressable, Text, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

export type ExamAttachment = {
  uri: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
};

const MAX_EXAMS = 3;

type Props = {
  value: ExamAttachment[];
  onChange: (files: ExamAttachment[]) => void;
  disabled?: boolean;
};

export function ExamAttachmentPicker({ value, onChange, disabled }: Props) {
  const styles = useThemedStyles(createStyles);

  async function pickExam() {
    if (disabled || value.length >= MAX_EXAMS) return;
    const result = await DocumentPicker.getDocumentAsync({
      type: ["image/*", "application/pdf"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    if (!asset.uri) return;
    onChange([
      ...value,
      {
        uri: asset.uri,
        name: asset.name ?? "exame",
        mimeType: asset.mimeType ?? "application/octet-stream",
        sizeBytes: asset.size ?? 0,
      },
    ]);
  }

  function removeAt(index: number) {
    onChange(value.filter((_, i) => i !== index));
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Exames anexos (opcional)</Text>
      {value.map((file, index) => (
        <View key={`${file.uri}-${index}`} style={styles.row}>
          <Text style={styles.fileName} numberOfLines={1}>
            {file.name}
          </Text>
          <Pressable onPress={() => removeAt(index)} disabled={disabled}>
            <Text style={styles.remove}>Remover</Text>
          </Pressable>
        </View>
      ))}
      <Pressable
        style={[styles.btn, (disabled || value.length >= MAX_EXAMS) && styles.btnDisabled]}
        onPress={() => void pickExam()}
        disabled={disabled || value.length >= MAX_EXAMS}
      >
        <Text style={styles.btnText}>
          {value.length >= MAX_EXAMS
            ? "Máximo de 3 exames"
            : `Anexar exame (${value.length}/${MAX_EXAMS})`}
        </Text>
      </Pressable>
    </View>
  );
}

function createStyles(t: MobileTheme) {
  return {
    wrap: { gap: 8 },
    label: { color: t.mutedForeground, fontWeight: "700" as const, fontSize: 13 },
    row: {
      flexDirection: "row" as const,
      alignItems: "center" as const,
      justifyContent: "space-between" as const,
      gap: 8,
      backgroundColor: t.background,
      borderRadius: 8,
      padding: 10,
    },
    fileName: { flex: 1, color: t.foreground, fontSize: 13 },
    remove: { color: t.destructive, fontWeight: "600" as const, fontSize: 12 },
    btn: {
      borderRadius: 8,
      borderWidth: 1,
      borderColor: t.border,
      padding: 12,
      alignItems: "center" as const,
      minHeight: clinicalCalmTouch.minSizePx,
      justifyContent: "center" as const,
    },
    btnDisabled: { opacity: 0.5 },
    btnText: { color: t.foreground, fontWeight: "600" as const, fontSize: 13 },
  };
}
