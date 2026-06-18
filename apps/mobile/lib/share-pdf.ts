import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";

export async function sharePdfFromBase64(fileName: string, pdfBase64: string): Promise<void> {
  const safeName = fileName.replace(/[^\w.-]+/g, "_") || "documento.pdf";
  const uri = `${FileSystem.cacheDirectory}${safeName}`;
  await FileSystem.writeAsStringAsync(uri, pdfBase64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Compartilhamento não disponível neste dispositivo.");
  }
  await Sharing.shareAsync(uri, {
    mimeType: "application/pdf",
    dialogTitle: safeName,
  });
}
