/** Campos estruturados da evolução gerada pela IA (espelho do JSON web). */
export type EvolutionReview = {
  nome: string;
  idade: string;
  dataAtendimento: string;
  queixa: string;
  diagnostico: string;
  conduta: string;
  transcription: string;
  examsAnalysis: string;
  patientMessage: string | null;
  clinicalMeta: Record<string, string> | undefined;
  professionalActionLabels: string[];
  patientHandoutBullets: string[];
  patientHandoutSummary: string | null;
};

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export function parseEvolutionResult(raw: unknown): EvolutionReview | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  const nome = str(d.nome);
  if (!nome) return null;

  const transcription =
    str(d.transcricao_corrigida) ||
    str(d.technicalTranscription) ||
    [str(d.queixa), str(d.diagnostico), str(d.conduta)].filter(Boolean).join("\n\n");

  const clinicalMeta =
    d.clinicalMeta && typeof d.clinicalMeta === "object" && !Array.isArray(d.clinicalMeta)
      ? Object.fromEntries(
          Object.entries(d.clinicalMeta as Record<string, unknown>)
            .filter(([, v]) => typeof v === "string")
            .map(([k, v]) => [k, v as string]),
        )
      : undefined;

  const profLabels: string[] = [];
  if (Array.isArray(d.professionalActions)) {
    for (const item of d.professionalActions) {
      if (item && typeof item === "object" && typeof (item as { label?: string }).label === "string") {
        profLabels.push((item as { label: string }).label);
      }
    }
  } else if (
    d.professionalActions &&
    typeof d.professionalActions === "object" &&
    Array.isArray((d.professionalActions as { items?: unknown[] }).items)
  ) {
    for (const item of (d.professionalActions as { items: { label?: string }[] }).items) {
      if (item?.label) profLabels.push(item.label);
    }
  }

  const bullets: string[] = [];
  if (Array.isArray(d.patientHandoutBullets)) {
    bullets.push(...d.patientHandoutBullets.filter((b): b is string => typeof b === "string"));
  } else if (
    d.patientHandout &&
    typeof d.patientHandout === "object" &&
    Array.isArray((d.patientHandout as { bullets?: unknown[] }).bullets)
  ) {
    bullets.push(...((d.patientHandout as { bullets: string[] }).bullets ?? []));
  }

  return {
    nome,
    idade: str(d.idade),
    dataAtendimento: str(d.dataAtendimento),
    queixa: str(d.queixa),
    diagnostico: str(d.diagnostico),
    conduta: str(d.conduta),
    transcription,
    examsAnalysis: str(d.examsAnalysis),
    patientMessage: str(d.patientMessage) || null,
    clinicalMeta,
    professionalActionLabels: profLabels,
    patientHandoutBullets: bullets,
    patientHandoutSummary: str(d.patientHandoutSummary) || null,
  };
}

export type SaveEvolutionRequest = {
  patientName: string;
  patientAge?: string;
  patientDiagnosis?: string;
  attendanceDate?: string;
  content: string;
  examsAnalysis?: string;
  linkedPatientId?: string;
  appointmentId?: string;
  clinicalMeta?: Record<string, string | undefined>;
  professionalActions?: { v: 1; items: unknown[] };
  patientHandout?: { v: 1; bullets: string[]; summary?: string };
};

/** Monta body do POST /api/v1/evolution/save a partir do JSON bruto da IA. */
export function buildSavePayload(
  review: EvolutionReview,
  raw: unknown,
  linkedPatientId?: string,
  appointmentId?: string,
): SaveEvolutionRequest {
  const d = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const payload: SaveEvolutionRequest = {
    patientName: review.nome,
    patientAge: review.idade || undefined,
    patientDiagnosis: review.diagnostico || undefined,
    attendanceDate: review.dataAtendimento || undefined,
    content: review.transcription,
    examsAnalysis: review.examsAnalysis || undefined,
    clinicalMeta: review.clinicalMeta,
    linkedPatientId,
    appointmentId,
  };

  if (
    d.professionalActions &&
    typeof d.professionalActions === "object" &&
    "items" in (d.professionalActions as object)
  ) {
    payload.professionalActions = d.professionalActions as SaveEvolutionRequest["professionalActions"];
  } else if (Array.isArray(d.professionalActions) && d.professionalActions.length > 0) {
    payload.professionalActions = { v: 1, items: d.professionalActions };
  }

  if (d.patientHandout && typeof d.patientHandout === "object") {
    payload.patientHandout = d.patientHandout as SaveEvolutionRequest["patientHandout"];
  } else if (review.patientHandoutBullets.length > 0 || review.patientHandoutSummary) {
    payload.patientHandout = {
      v: 1,
      bullets: review.patientHandoutBullets,
      summary: review.patientHandoutSummary ?? undefined,
    };
  }

  return payload;
}
