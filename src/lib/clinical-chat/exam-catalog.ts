/**
 * Catálogo leve de exames do paciente para resolução sob demanda no chat.
 */
import { prisma } from "@/lib/prisma";
import {
  createPatientExamSignedUrl,
  resolveExamStoragePath,
} from "@/lib/patient-exam-storage";

export type PatientExamCatalogEntry = {
  id: string;
  title: string;
  createdAt: Date;
  fileType: string;
  /**
   * URL assinada de 60 s para o servidor buscar o conteúdo do exame na
   * análise de chat. Nunca é uma URL pública do Storage — o bucket
   * `patient-exams` é privado (LGPD art. 46).
   */
  fileUrl: string;
  hasAiSummary: boolean;
};

/** Resolve o caminho privado do exame e emite signed URL de curta duração. */
async function signedExamUrlForRow(row: { storagePath: string | null }): Promise<string> {
  const objectPath = resolveExamStoragePath(row);
  if (!objectPath) return "";
  return (await createPatientExamSignedUrl(objectPath)) ?? "";
}

export async function loadPatientExamCatalog(
  patientId: string,
  userId: string,
): Promise<PatientExamCatalogEntry[]> {
  const rows = await prisma.patientExam.findMany({
    where: { patientId, patient: { userId } },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      title: true,
      createdAt: true,
      fileType: true,
      storagePath: true,
      aiSummary: true,
      source: true,
      documentType: true,
    },
  });

  return Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      title:
        r.title?.trim() ||
        (r.source === "AI_GENERATED" && r.documentType
          ? `Documento ${r.documentType}`
          : "Exame/documento"),
      createdAt: r.createdAt,
      fileType: r.fileType,
      fileUrl: await signedExamUrlForRow(r),
      hasAiSummary: Boolean(r.aiSummary?.trim()),
    })),
  );
}

export async function getPatientExamForAnalysis(
  examId: string,
  patientId: string,
  userId: string,
): Promise<PatientExamCatalogEntry | null> {
  const row = await prisma.patientExam.findFirst({
    where: { id: examId, patientId, patient: { userId } },
    select: {
      id: true,
      title: true,
      createdAt: true,
      fileType: true,
      storagePath: true,
      aiSummary: true,
      source: true,
      documentType: true,
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    title:
      row.title?.trim() ||
      (row.source === "AI_GENERATED" && row.documentType
        ? `Documento ${row.documentType}`
        : "Exame/documento"),
    createdAt: row.createdAt,
    fileType: row.fileType,
    fileUrl: await signedExamUrlForRow(row),
    hasAiSummary: Boolean(row.aiSummary?.trim()),
  };
}
