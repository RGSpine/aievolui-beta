import * as FileSystem from "expo-file-system/legacy";
import { ApiClientError } from "@/lib/api-client";

export async function getLocalFileSize(uri: string): Promise<number> {
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists || typeof info.size !== "number") {
    throw new Error("Arquivo de áudio não encontrado.");
  }
  return info.size;
}

/** PUT direto do arquivo local — evita `blob.arrayBuffer()` (indisponível no React Native). */
export async function putLocalFileToSignedUrl(params: {
  uri: string;
  signedUrl: string;
  contentType: string;
}): Promise<void> {
  const result = await FileSystem.uploadAsync(params.signedUrl, params.uri, {
    httpMethod: "PUT",
    headers: { "Content-Type": params.contentType },
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
  });

  if (result.status < 200 || result.status >= 300) {
    throw new ApiClientError(
      "Falha ao enviar arquivo para Storage.",
      "UPLOAD_FAILED",
      result.status,
    );
  }
}
