import { API_BASE_URL } from "@/lib/config";
import { getAccessToken } from "@/lib/auth";

type ApiSuccess<T> = {
  ok: true;
  data: T;
  meta: { apiVersion: string };
};

type ApiError = {
  ok: false;
  error: { code: string; message: string };
  meta: { apiVersion: string };
};

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw new ApiClientError("Sessão expirada. Faça login novamente.", "UNAUTHORIZED", 401);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });

  let body: ApiSuccess<T> | ApiError;
  try {
    body = (await res.json()) as ApiSuccess<T> | ApiError;
  } catch {
    throw new ApiClientError(
      res.ok ? "Resposta inválida do servidor." : `Erro HTTP ${res.status}`,
      "INVALID_RESPONSE",
      res.status,
    );
  }

  if (!body.ok) {
    throw new ApiClientError(body.error.message, body.error.code, res.status);
  }

  return body.data;
}

export type MeProfile = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  profession: string | null;
  councilType: string | null;
  councilNumber: string | null;
  officeAddress: string | null;
  plan: {
    effective: string;
    stored: string;
    limits: {
      maxEvolutions: number;
      maxPatients: number;
      maxAudioMinutes: number;
      canAnalyzeImages: boolean;
    };
  };
  billing: {
    managedOnWeb: true;
    subscriptionUrl: string;
    hasActiveSubscription: boolean;
  };
};

export type PatientSummary = {
  id: string;
  name: string;
  lastEvolutionDate: string | null;
  evolutionCount: number;
};

export type PatientEvolutionSummary = {
  id: string;
  date: string;
  content: string | null;
  pdfUrl: string | null;
  appointmentId: string | null;
  appointmentSlotLabel: string | null;
};

export type PatientDetail = {
  id: string;
  name: string;
  age: string | null;
  diagnosis: string | null;
  history: string | null;
  clinicalSummary: string | null;
  clinicalCaseHighlights: string[] | null;
  lastVisit: string | null;
  evolutionCount: number;
  pendingProfessionalActionsCount: number;
  latestProfessionalActions?: { v: 1; items: { label: string; completed?: boolean }[] } | null;
  evolutions: PatientEvolutionSummary[];
};

export type AppointmentRow = {
  id: string;
  patientId: string;
  patientName: string;
  startAt: string;
  endAt: string;
  status: string;
  title: string | null;
};

export type DocumentTypeRow = { key: string; label: string };

export type DocumentQuota = {
  plan: string;
  usedThisMonth: number;
  limitThisMonth: number | null;
  unlimited: boolean;
};

export function fetchMe() {
  return apiFetch<MeProfile>("/me");
}

export async function fetchPatients(): Promise<PatientSummary[]> {
  const data = await apiFetch<{ patients: PatientSummary[] }>("/patients");
  return data.patients;
}

export async function fetchPatientDetail(patientId: string): Promise<PatientDetail> {
  const data = await apiFetch<{ patient: PatientDetail }>(`/patients/${patientId}`);
  return data.patient;
}

export async function fetchAppointments(start: string, end: string): Promise<AppointmentRow[]> {
  const q = new URLSearchParams({ start, end });
  const data = await apiFetch<{ appointments: AppointmentRow[] }>(`/agenda/appointments?${q}`);
  return data.appointments;
}

export async function createAppointment(body: {
  patientId: string;
  startAt: string;
  endAt: string;
  title?: string;
}): Promise<{ id: string; createdPatient: boolean }> {
  return apiFetch("/agenda/appointments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function cancelAppointment(appointmentId: string): Promise<void> {
  await apiFetch(`/agenda/appointments/${appointmentId}/cancel`, { method: "POST" });
}

export async function fetchDocumentTypes(): Promise<DocumentTypeRow[]> {
  const data = await apiFetch<{ types: DocumentTypeRow[] }>("/documents/types");
  return data.types;
}

export async function fetchDocumentQuota(): Promise<DocumentQuota> {
  return apiFetch<DocumentQuota>("/documents/quota");
}

export async function generateDocument(body: {
  patientId: string;
  documentType: string;
  transcription: string;
  destinationEmail?: string;
  professionalName?: string;
  profession?: string;
  councilType?: string;
  councilNumber?: string;
  officeAddress?: string;
  phone?: string;
  professionalEmail?: string;
}): Promise<{
  fileName: string;
  publicUrl: string | null;
  shareUrl: string | null;
  pdfBase64: string;
}> {
  return apiFetch("/documents/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export type SignUploadKind = "audio" | "exam";

export type SignUploadData = {
  bucket: string;
  path: string;
  token: string;
  signedUrl: string;
  expiresInSeconds: number;
  maxSizeBytes: number;
  contentType: string;
};

export async function signUpload(params: {
  kind: SignUploadKind;
  contentType: string;
  sizeBytes: number;
}): Promise<SignUploadData> {
  return apiFetch<SignUploadData>("/uploads/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
}

export type EvolutionAsyncPayload = {
  async: true;
  jobId: string;
  status: string;
  createdAt: string;
};

export type EvolutionV1SyncPayload = Record<string, unknown> & { async?: never };

export type EvolutionV1Payload = EvolutionAsyncPayload | EvolutionV1SyncPayload;

export async function generateEvolution(formData: FormData): Promise<EvolutionV1Payload> {
  return apiFetch<EvolutionV1Payload>("/evolution", {
    method: "POST",
    body: formData,
  });
}

export type EvolutionJobPayload =
  | { status: "SUCCEEDED"; result: unknown; finishedAt: string | null }
  | { status: "FAILED"; error: string; finishedAt: string | null }
  | {
      status: "QUEUED" | "PROCESSING";
      startedAt: string | null;
      createdAt: string;
    };

export async function fetchEvolutionJob(jobId: string): Promise<EvolutionJobPayload> {
  return apiFetch<EvolutionJobPayload>(`/evolution/jobs/${jobId}`);
}

export type SaveEvolutionResponse = {
  evolutionId: string;
  patientId: string;
  isNewPatient: boolean;
};

export async function saveEvolutionReview(body: {
  patientName: string;
  patientAge?: string;
  patientDiagnosis?: string;
  attendanceDate?: string;
  content: string;
  examsAnalysis?: string;
  linkedPatientId?: string;
  clinicalMeta?: Record<string, string | undefined>;
  professionalActions?: { v: 1; items: unknown[] };
  patientHandout?: { v: 1; bullets: string[]; summary?: string };
}): Promise<SaveEvolutionResponse> {
  return apiFetch<SaveEvolutionResponse>("/evolution/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
