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
  medicationsAndSupplements?: { v: 1; items: unknown[]; summary?: string };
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

  if (
    d.medicationsAndSupplements &&
    typeof d.medicationsAndSupplements === "object" &&
    "items" in (d.medicationsAndSupplements as object)
  ) {
    payload.medicationsAndSupplements =
      d.medicationsAndSupplements as SaveEvolutionRequest["medicationsAndSupplements"];
  } else if (
    Array.isArray(d.medicationsAndSupplements) &&
    d.medicationsAndSupplements.length > 0
  ) {
    payload.medicationsAndSupplements = { v: 1, items: d.medicationsAndSupplements };
  }

  return payload;
}

function professionalActionsHasContent(
  stored: { v: 1; items: unknown[] } | undefined,
): boolean {
  if (!stored?.items?.length) return false;
  return stored.items.some(
    (item) =>
      item &&
      typeof item === "object" &&
      "label" in item &&
      typeof (item as { label?: unknown }).label === "string" &&
      (item as { label: string }).label.trim().length > 0,
  );
}

function patientHandoutHasContent(
  stored: { v: 1; bullets: string[]; summary?: string } | undefined,
): boolean {
  if (!stored) return false;
  return stored.bullets.length > 0 || Boolean(stored.summary?.trim());
}

function medicationsAndSupplementsHasContent(
  stored: { v: 1; items: unknown[]; summary?: string } | undefined,
): boolean {
  if (!stored) return false;
  const hasNamedItem = stored.items.some(
    (item) =>
      item &&
      typeof item === "object" &&
      "name" in item &&
      typeof (item as { name?: unknown }).name === "string" &&
      (item as { name: string }).name.trim().length > 0,
  );
  return hasNamedItem || Boolean(stored.summary?.trim());
}

function clinicalMetaHasContent(meta: Record<string, string | undefined> | undefined): boolean {
  if (!meta) return false;
  return Object.values(meta).some((v) => typeof v === "string" && v.trim().length > 0);
}

/** Preserva artefatos copiados («Continuar da última») quando a IA devolve vazio. */
export function mergeCopiedArtifactsIntoPayload(
  payload: SaveEvolutionRequest,
  copied: {
    professionalActions?: { v: 1; items: unknown[] };
    patientHandout?: { v: 1; bullets: string[]; summary?: string };
    medicationsAndSupplements?: { v: 1; items: unknown[]; summary?: string };
    clinicalMeta?: Record<string, string | undefined>;
  },
): void {
  if (
    !professionalActionsHasContent(payload.professionalActions) &&
    professionalActionsHasContent(copied.professionalActions)
  ) {
    payload.professionalActions = copied.professionalActions;
  }
  if (
    !patientHandoutHasContent(payload.patientHandout) &&
    patientHandoutHasContent(copied.patientHandout)
  ) {
    payload.patientHandout = copied.patientHandout;
  }
  if (
    !medicationsAndSupplementsHasContent(payload.medicationsAndSupplements) &&
    medicationsAndSupplementsHasContent(copied.medicationsAndSupplements)
  ) {
    payload.medicationsAndSupplements = copied.medicationsAndSupplements;
  }
  if (!clinicalMetaHasContent(payload.clinicalMeta) && clinicalMetaHasContent(copied.clinicalMeta)) {
    payload.clinicalMeta = copied.clinicalMeta;
  }
}

export type CopiedEvolutionArtifacts = {
  professionalActions?: { v: 1; items: unknown[] };
  patientHandout?: { v: 1; bullets: string[]; summary?: string };
  medicationsAndSupplements?: { v: 1; items: unknown[]; summary?: string };
  clinicalMeta?: Record<string, string | undefined>;
};

/**
 * Injeta artefactos copiados («Continuar da última») no JSON bruto da IA
 * quando a resposta veio vazia — para a UI de revisão refletir o copy-last
 * (não só o payload de save).
 */
export function mergeCopiedArtifactsIntoRawResult(
  raw: unknown,
  copied: CopiedEvolutionArtifacts | null | undefined,
): unknown {
  if (!copied || !raw || typeof raw !== "object") return raw;
  const d = { ...(raw as Record<string, unknown>) };

  const rawActions = d.professionalActions;
  const actionsAsStored =
    rawActions && typeof rawActions === "object" && "items" in (rawActions as object)
      ? (rawActions as { v: 1; items: unknown[] })
      : Array.isArray(rawActions)
        ? { v: 1 as const, items: rawActions }
        : undefined;
  if (
    !professionalActionsHasContent(actionsAsStored) &&
    professionalActionsHasContent(copied.professionalActions)
  ) {
    d.professionalActions = copied.professionalActions;
  }

  const rawHandout = d.patientHandout;
  const handoutAsStored =
    rawHandout && typeof rawHandout === "object"
      ? (rawHandout as { v: 1; bullets: string[]; summary?: string })
      : undefined;
  const handoutFromTopLevel =
    Array.isArray(d.patientHandoutBullets) || typeof d.patientHandoutSummary === "string"
      ? {
          v: 1 as const,
          bullets: Array.isArray(d.patientHandoutBullets)
            ? (d.patientHandoutBullets as string[])
            : [],
          summary:
            typeof d.patientHandoutSummary === "string" ? d.patientHandoutSummary : undefined,
        }
      : undefined;
  if (
    !patientHandoutHasContent(handoutAsStored) &&
    !patientHandoutHasContent(handoutFromTopLevel) &&
    patientHandoutHasContent(copied.patientHandout)
  ) {
    d.patientHandout = copied.patientHandout;
    d.patientHandoutBullets = copied.patientHandout!.bullets;
    if (copied.patientHandout!.summary) {
      d.patientHandoutSummary = copied.patientHandout!.summary;
    }
  }

  const rawMeds = d.medicationsAndSupplements;
  const medsAsStored =
    rawMeds && typeof rawMeds === "object" && "items" in (rawMeds as object)
      ? (rawMeds as { v: 1; items: unknown[]; summary?: string })
      : Array.isArray(rawMeds)
        ? { v: 1 as const, items: rawMeds }
        : undefined;
  if (
    !medicationsAndSupplementsHasContent(medsAsStored) &&
    medicationsAndSupplementsHasContent(copied.medicationsAndSupplements)
  ) {
    d.medicationsAndSupplements = copied.medicationsAndSupplements;
  }

  const rawMeta =
    d.clinicalMeta && typeof d.clinicalMeta === "object" && !Array.isArray(d.clinicalMeta)
      ? (d.clinicalMeta as Record<string, string | undefined>)
      : undefined;
  if (!clinicalMetaHasContent(rawMeta) && clinicalMetaHasContent(copied.clinicalMeta)) {
    d.clinicalMeta = copied.clinicalMeta;
  }

  return d;
}
