import { AppointmentSource, Prisma } from "@prisma/client";

/** Nome do paciente placeholder usado só para marcações GOOGLE_SYNC sem vínculo clínico. */
export const GOOGLE_AGENDA_PLACEHOLDER_PATIENT_NAME = "Compromisso (Google Agenda)";

/** Filtro Prisma: pacientes clínicos (exclui placeholder da agenda Google). */
export const clinicalPatientWhere: Prisma.PatientWhereInput = {
  agendaOnly: false,
};

export function isConsultaGoogleSummary(summary?: string | null): boolean {
  return Boolean(summary?.trim() && /^Consulta\s*[—–-]\s*.+$/i.test(summary.trim()));
}

/** Rótulo exibido na agenda — prioriza título do evento Google. */
export function appointmentPatientDisplayName(input: {
  source: AppointmentSource;
  title: string | null;
  patientName: string;
}): string {
  const title = input.title?.trim();
  if (input.source === AppointmentSource.GOOGLE_SYNC) {
    return title || input.patientName;
  }
  return title ? `${input.patientName} — ${title}` : input.patientName;
}
