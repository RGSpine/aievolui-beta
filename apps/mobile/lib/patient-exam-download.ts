import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { API_BASE_URL } from "@/lib/config";
import { getAccessToken } from "@/lib/auth";
import { getDeviceIdHeader } from "@/lib/access-session";
import { getIntraUserHeaders } from "@/lib/intra-user-session";
import { ApiClientError } from "@/lib/api-client";

function appOriginFromApiBase(): string {
  return API_BASE_URL.replace(/\/api\/v1\/?$/, "");
}

/**
 * Baixa um exame de paciente com autenticação por header (`Authorization`),
 * em vez de expor o JWT na URL do `Linking.openURL`.
 *
 * 1) `POST /api/patient-exams/<examId>/file-link` (Bearer + x-device-id) →
 *    signed URL de 60 s em JSON.
 * 2) `FileSystem.downloadAsync` guarda o objeto no cache local.
 * 3) Devolve a URI local para abrir/compartilhar via `Sharing`.
 */
export async function downloadPatientExamToCache(params: {
  examId: string;
  fileName?: string | null;
  mimeType?: string | null;
}): Promise<{ uri: string; fileName: string; mimeType: string }> {
  const token = await getAccessToken();
  if (!token) {
    throw new ApiClientError("Sessão expirada. Faça login novamente.", "UNAUTHORIZED", 401);
  }

  const deviceHeaders = await getDeviceIdHeader().catch(() => ({}));
  const intraHeaders = await getIntraUserHeaders().catch(() => ({}));

  const linkRes = await fetch(
    `${appOriginFromApiBase()}/api/patient-exams/${encodeURIComponent(params.examId)}/file-link?download=1`,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        ...deviceHeaders,
        ...intraHeaders,
      },
    },
  );

  if (!linkRes.ok) {
    const payload = await linkRes.json().catch(() => null);
    const message =
      payload && typeof payload.error === "string"
        ? payload.error
        : "Não foi possível gerar o link do exame.";
    throw new ApiClientError(message, "EXAM_LINK_FAILED", linkRes.status);
  }

  const link = (await linkRes.json()) as {
    url: string;
    fileName: string;
    mimeType: string;
  };
  if (!link?.url) {
    throw new ApiClientError("Link do exame inválido.", "EXAM_LINK_FAILED", 500);
  }

  const safeName = (params.fileName || link.fileName || `${params.examId}.bin`).replace(
    /[^\w.-]+/g,
    "_",
  );
  const targetUri = `${FileSystem.cacheDirectory}exame-${Date.now()}-${safeName}`;
  const downloaded = await FileSystem.downloadAsync(link.url, targetUri);
  if (downloaded.status < 200 || downloaded.status >= 300) {
    throw new ApiClientError(
      "Falha ao baixar o exame.",
      "EXAM_DOWNLOAD_FAILED",
      downloaded.status,
    );
  }

  return {
    uri: downloaded.uri,
    fileName: safeName,
    mimeType: params.mimeType || link.mimeType || "application/octet-stream",
  };
}

/** Abre o exame baixado via folha de compartilhamento / visualizador do SO. */
export async function openPatientExamOnDevice(params: {
  examId: string;
  fileName?: string | null;
  mimeType?: string | null;
}): Promise<void> {
  const file = await downloadPatientExamToCache(params);
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Visualizador de arquivos não disponível neste dispositivo.");
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: file.mimeType,
    dialogTitle: file.fileName,
  });
}
