"use server";

import { auth } from "@/auth";
import { uploadToDrive } from "@/lib/google-drive";

export interface UploadPDFResult {
  success: boolean;
  fileId?: string;
  webViewLink?: string;
  error?: string;
}

/**
 * Server Action para fazer upload do PDF no Google Drive
 * @param pdfBase64 PDF em base64
 * @param fileName Nome do arquivo
 */
export async function uploadPDFToDrive(
  pdfBase64: string,
  fileName: string
): Promise<UploadPDFResult> {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return {
        success: false,
        error: "Usuário não autenticado",
      };
    }

    // Verificar se há accessToken na sessão
    const accessToken =
      session && "accessToken" in session
        ? (session as { accessToken?: string }).accessToken
        : undefined;
    if (!accessToken) {
      return {
        success: false,
        error: "Token de acesso do Google não encontrado. Faça login novamente.",
      };
    }

    // Converter base64 para Buffer
    const pdfBuffer = Buffer.from(pdfBase64, 'base64');

    // Fazer upload no Drive
    const result = await uploadToDrive(pdfBuffer, fileName, accessToken);

    return {
      success: true,
      fileId: result.fileId,
      webViewLink: result.webViewLink,
    };
  } catch (error) {
    console.error("Erro ao fazer upload do PDF:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido ao fazer upload do PDF",
    };
  }
}

