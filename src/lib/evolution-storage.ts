import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase-server";

/**
 * Bucket `evolutions` (PDFs de evolução clínica) — PRIVADO.
 *
 * Mesmo modelo do bucket `patient-exams`: nenhuma URL pública é servida.
 * O PDF é lido por endpoint autenticado e entregue via signed URL de 60 s.
 *
 * Persistimos `evolution-storage://<path>` em `Evolution.pdfUrl` (esquema
 * interno que nunca resolve fora do servidor). Registros antigos podem ter a
 * URL pública legada — `evolutionStoragePathFromUrl` extrai o caminho dela.
 */
export const EVOLUTIONS_BUCKET = "evolutions";
export const EVOLUTION_SIGNED_URL_TTL_SECONDS = 60;

const LEGACY_MARKER = `/storage/v1/object/public/${EVOLUTIONS_BUCKET}/`;
const INTERNAL_PREFIX = "evolution-storage://";

/** Extrai o caminho do objeto de `evolution-storage://<path>` ou de URL pública legada. */
export function evolutionStoragePathFromUrl(
  url: string | null | undefined,
): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith(INTERNAL_PREFIX)) {
    const path = trimmed.slice(INTERNAL_PREFIX.length).split("?")[0] ?? "";
    return path || null;
  }
  const idx = trimmed.indexOf(LEGACY_MARKER);
  if (idx === -1) return null;
  const raw = trimmed.slice(idx + LEGACY_MARKER.length).split("?")[0] ?? "";
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Extrai o caminho de uma URL pública legada do bucket `evolutions`. */
export function storagePathFromLegacyEvolutionPublicUrl(
  url: string | null | undefined,
): string | null {
  if (!url) return null;
  const idx = url.indexOf(LEGACY_MARKER);
  if (idx === -1) return null;
  const raw = url.slice(idx + LEGACY_MARKER.length).split("?")[0] ?? "";
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Emite signed URL de 60 s para o PDF de evolução. `null` se o objeto não existir. */
export async function createEvolutionSignedUrl(
  objectPath: string,
  ttlSeconds: number = EVOLUTION_SIGNED_URL_TTL_SECONDS,
  download?: { fileName: string },
): Promise<string | null> {
  if (!objectPath) return null;
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.storage
    .from(EVOLUTIONS_BUCKET)
    .createSignedUrl(
      objectPath,
      ttlSeconds,
      download ? { download: download.fileName } : undefined,
    );
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
