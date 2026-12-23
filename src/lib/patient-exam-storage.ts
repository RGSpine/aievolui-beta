import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase-server";

/**
 * Acesso ao bucket de exames/documentos do paciente.
 *
 * O bucket é PRIVADO: nenhuma URL pública é gerada. Todo acesso é mediado por
 * signed URL de curta duração emitida no servidor, depois de autorização
 * (LGPD art. 46 — medidas técnicas aptas a proteger dados sensíveis).
 *
 * Este é o único módulo que fala com `storage.from(EXAMS_BUCKET)`. Não use
 * `.storage.from("patient-exams")` em nenhum outro lugar.
 */
export const PATIENT_EXAMS_BUCKET = "patient-exams";

/**
 * TTL da signed URL. Curto de propósito: a URL é repassada num 302 e nunca
 * fica no HTML, então 60 s bastam para o browser buscar o objeto — e limitam
 * a janela de vazamento caso a URL apareça em histórico/log.
 */
export const PATIENT_EXAM_SIGNED_URL_TTL_SECONDS = 60;

export type PatientExamUploadInput = {
  objectPath: string;
  data: Buffer;
  contentType: string;
};

export type PatientExamUploadResult =
  | { ok: true; objectPath: string }
  | { ok: false; error: string };

export async function uploadPatientExamObject(
  input: PatientExamUploadInput,
): Promise<PatientExamUploadResult> {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.storage
    .from(PATIENT_EXAMS_BUCKET)
    .upload(input.objectPath, input.data, {
      contentType: input.contentType,
      upsert: false,
    });

  if (error) {
    if (error.message.includes("Bucket") || error.message.includes("not found")) {
      return {
        ok: false,
        error: `Bucket '${PATIENT_EXAMS_BUCKET}' ausente no Supabase Storage. Crie o bucket PRIVADO para usar a Pasta de Exames.`,
      };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true, objectPath: input.objectPath };
}

/** Signed URL para leitura. `null` se o objeto não existir ou o Storage falhar. */
export async function createPatientExamSignedUrl(
  objectPath: string,
  ttlSeconds: number = PATIENT_EXAM_SIGNED_URL_TTL_SECONDS,
  download?: { fileName: string },
): Promise<string | null> {
  if (!objectPath) return null;
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.storage
    .from(PATIENT_EXAMS_BUCKET)
    .createSignedUrl(objectPath, ttlSeconds, download ? { download: download.fileName } : undefined);

  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/** Remove um objeto. Idempotente: objeto ausente não é erro fatal. */
export async function removePatientExamObject(objectPath: string): Promise<boolean> {
  if (!objectPath) return false;
  const admin = createSupabaseAdminClient();
  const { error } = await admin.storage.from(PATIENT_EXAMS_BUCKET).remove([objectPath]);
  if (error) {
    console.warn("[patient-exam-storage] remove:", error.message);
    return false;
  }
  return true;
}

/**
 * Extrai o caminho do objeto de uma URL pública legada
 * (`.../object/public/patient-exams/<path>`).
 *
 * Usado só no backfill e no fallback de registros antigos. Não gera URL pública.
 */
export function storagePathFromLegacyPublicUrl(publicUrl: string | null | undefined): string | null {
  if (!publicUrl) return null;
  const marker = `/object/public/${PATIENT_EXAMS_BUCKET}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  const raw = publicUrl.slice(idx + marker.length).split("?")[0] ?? "";
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Resolve o caminho efetivo de um exame, tolerando registros ainda sem
 * `storagePath` (backfill pendente).
 */
export function resolveExamStoragePath(exam: {
  storagePath?: string | null;
  fileUrl?: string | null;
}): string | null {
  const direct = exam.storagePath?.trim();
  if (direct) return direct;
  return storagePathFromLegacyPublicUrl(exam.fileUrl);
}

/** Erro honesto quando o app roda com o bucket público e o objeto não pode ser localizado. */
export const EXAM_STORAGE_LEGACY_MISSING =
  "Arquivo não localizado no armazenamento privado. Rode o backfill de storage_path.";

const EXT_BY_MIME: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

/**
 * Nome de arquivo seguro para `Content-Disposition`. Remove aspas, quebras de
 * linha e caminhos para não quebrar o header nem permitir injeção.
 */
export function buildPatientExamDownloadName(exam: {
  title?: string | null;
  fileType?: string | null;
  storagePath?: string | null;
}): string {
  const fallbackExt = EXT_BY_MIME[exam.fileType ?? ""] ?? "";
  const fromPath = exam.storagePath?.split("/").pop() ?? "";
  const source = (exam.title?.trim() || fromPath || "documento").normalize("NFD");
  const cleaned = source
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 120);
  const base = cleaned.replace(/^[._]+/, "") || "documento";
  return /\.[a-z0-9]{2,5}$/i.test(base) ? base : `${base}${fallbackExt}`;
}

/**
 * Anexa um JWT a uma URL do nosso próprio app, para que clientes nativos que
 * só conseguem abrir URLs (ex.: `Linking.openURL`) continuem autorizados sem
 * precisar de header `Authorization`.
 *
 * Aceita URL relativa (`/api/...`) ou absoluta no nosso host. Preserva as demais
 * query params; sobrescreve `access_token`.
 */
export function appendAccessTokenToUrl(url: string, accessToken: string): string {
  const base = "https://placeholder.invalid";
  const parsed = new URL(url, base);
  parsed.searchParams.set("access_token", accessToken);
  return url.startsWith("http://") || url.startsWith("https://")
    ? parsed.toString()
    : `${parsed.pathname}${parsed.search}${parsed.hash}`;
}
