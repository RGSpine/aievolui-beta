import { google } from 'googleapis';

const FOLDER_NAME = 'EvoluAI';
const MIME_TYPE_PDF = 'application/pdf';

/**
 * Verifica se a pasta "EvoluAI" existe no Drive do usuário
 * Se não existir, cria a pasta
 */
async function getOrCreateFolder(accessToken: string): Promise<string> {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });

  const drive = google.drive({ version: 'v3', auth });

  try {
    // Buscar pasta "EvoluAI" no Drive do usuário
    const response = await drive.files.list({
      q: `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
      fields: 'files(id, name)',
      spaces: 'drive',
    });

    if (response.data.files && response.data.files.length > 0) {
      // Pasta já existe, retornar ID
      return response.data.files[0].id!;
    }

    // Pasta não existe, criar
    const folderResponse = await drive.files.create({
      requestBody: {
        name: FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      },
      fields: 'id',
    });

    return folderResponse.data.id!;
  } catch (error) {
    console.error('Erro ao buscar/criar pasta no Drive:', error);
    throw new Error('Não foi possível acessar o Google Drive. Verifique as permissões.');
  }
}

/**
 * Faz upload de um PDF para o Google Drive do usuário
 * @param pdfBuffer Buffer do arquivo PDF
 * @param fileName Nome do arquivo (ex: "01-01-2026 - João Silva.pdf")
 * @param accessToken Token de acesso do Google OAuth
 * @returns Link de visualização do arquivo no Drive
 */
export async function uploadToDrive(
  pdfBuffer: Buffer,
  fileName: string,
  accessToken: string
): Promise<{ fileId: string; webViewLink: string }> {
  try {
    const auth = new google.auth.OAuth2();
    auth.setCredentials({ access_token: accessToken });

    const drive = google.drive({ version: 'v3', auth });

    // Obter ou criar pasta "EvoluAI"
    const folderId = await getOrCreateFolder(accessToken);

    // Fazer upload do arquivo
    const fileResponse = await drive.files.create({
      requestBody: {
        name: fileName,
        parents: [folderId],
        mimeType: MIME_TYPE_PDF,
      },
      media: {
        mimeType: MIME_TYPE_PDF,
        body: pdfBuffer,
      },
      fields: 'id, webViewLink',
    });

    if (!fileResponse.data.id || !fileResponse.data.webViewLink) {
      throw new Error('Erro ao fazer upload: dados incompletos');
    }

    return {
      fileId: fileResponse.data.id,
      webViewLink: fileResponse.data.webViewLink,
    };
  } catch (error) {
    console.error('Erro ao fazer upload para o Google Drive:', error);
    throw new Error(
      error instanceof Error
        ? error.message
        : 'Erro desconhecido ao fazer upload para o Google Drive'
    );
  }
}

