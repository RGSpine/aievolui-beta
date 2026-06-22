import { signUpload } from "@/lib/api-client";
import { getLocalFileSize, putLocalFileToSignedUrl } from "@/lib/local-file-upload";
import type { ExamAttachment } from "@/components/ExamAttachmentPicker";

function normalizeExamMime(mimeType: string, fileName: string): string {
  const base = mimeType.split(";")[0].trim().toLowerCase();
  if (base && base !== "application/octet-stream") {
    return base === "image/jpg" ? "image/jpeg" : base;
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".gif")) return "image/gif";
  return "image/jpeg";
}

/** Envia exames locais via signed URL e retorna paths para `examStoragePaths`. */
export async function uploadExamAttachments(files: ExamAttachment[]): Promise<string[]> {
  const paths: string[] = [];
  for (const file of files) {
    const contentType = normalizeExamMime(file.mimeType, file.name);
    const sizeBytes = file.sizeBytes > 0 ? file.sizeBytes : await getLocalFileSize(file.uri);
    const signed = await signUpload({
      kind: "exam",
      contentType,
      sizeBytes,
    });
    await putLocalFileToSignedUrl({
      uri: file.uri,
      signedUrl: signed.signedUrl,
      contentType: signed.contentType,
    });
    paths.push(signed.path);
  }
  return paths;
}
