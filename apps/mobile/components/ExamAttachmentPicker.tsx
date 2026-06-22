import { Pressable, StyleSheet, Text, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";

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

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { color: "#cbd5e1", fontWeight: "700", fontSize: 13 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    backgroundColor: "#111827",
    borderRadius: 8,
    padding: 10,
  },
  fileName: { flex: 1, color: "#e2e8f0", fontSize: 13 },
  remove: { color: "#fca5a5", fontWeight: "600", fontSize: 12 },
  btn: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#475569",
    padding: 12,
    alignItems: "center",
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: "#cbd5e1", fontWeight: "600", fontSize: 13 },
});
