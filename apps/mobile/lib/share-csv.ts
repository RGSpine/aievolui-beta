import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

export async function shareCsvFromBase64(fileName: string, csvBase64: string): Promise<void> {
  const safeName = fileName.replace(/[^\w.-]+/g, "_") || "receita-saude.csv";
  const uri = `${FileSystem.cacheDirectory}${safeName}`;
  await FileSystem.writeAsStringAsync(uri, csvBase64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Compartilhamento não disponível neste dispositivo.");
  }
  await Sharing.shareAsync(uri, {
    mimeType: "text/csv",
    dialogTitle: safeName,
  });
}
