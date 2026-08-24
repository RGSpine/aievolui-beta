import { API_BASE_URL } from "@/lib/config";
import { getAccessToken } from "@/lib/auth";
import { getDeviceIdHeader } from "@/lib/access-session";
import { getIntraUserHeaders } from "@/lib/intra-user-session";

type ApiSuccess<T> = {
  ok: true;
  data: T;
  meta: { apiVersion: string };
};

type ApiError = {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta: { apiVersion: string };
};

export class ApiClientError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

type ApiErrorPayload = {
  code: string;
  message: string;
  details?: unknown;
};

async function parseApiResponse<T>(res: Response): Promise<T> {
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
    const err = body.error as ApiErrorPayload;
    throw new ApiClientError(err.message, err.code, res.status, err.details);
  }

  return body.data;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw new ApiClientError("Sessão expirada. Faça login novamente.", "UNAUTHORIZED", 401);
  }

  const deviceHeaders = await getDeviceIdHeader().catch(() => ({}));
  const intraHeaders = await getIntraUserHeaders().catch(() => ({}));

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...deviceHeaders,
      ...intraHeaders,
      ...(init?.headers ?? {}),
    },
  });

  return parseApiResponse<T>(res);
}

async function apiFetchMultipart<T>(path: string, formData: FormData): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw new ApiClientError("Sessão expirada. Faça login novamente.", "UNAUTHORIZED", 401);
  }

  const deviceHeaders = await getDeviceIdHeader().catch(() => ({}));
  const intraHeaders = await getIntraUserHeaders().catch(() => ({}));

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...deviceHeaders,
      ...intraHeaders,
    },
    body: formData,
  });

  return parseApiResponse<T>(res);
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
  usage: {
    evolutionsUsedThisMonth: number;
    evolutionsLimit: number;
    patientsUsed: number;
    patientsLimit: number;
  };
  billing: {
    managedOnWeb: true;
    subscriptionUrl: string;
    hasActiveSubscription: boolean;
  };
  team?: {
    supported: boolean;
    requiresSelection: boolean;
    profiles: Array<{
      id: string;
      name: string;
      color: string;
      role: "ADMIN" | "MEMBER";
      isOwner: boolean;
      hasPin: boolean;
    }>;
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
  patientAgendaColor: string;
  startAt: string;
  endAt: string;
  status: string;
  title: string | null;
  timezoneAtBooking?: string;
  source?: string;
  confirmationStatus?: string;
  hasEvolution?: boolean;
  serviceName?: string | null;
};

export type AgendaPatientOption = { id: string; name: string };

export type SuggestedSlotRow = { startAt: string; endAt: string; label: string };

export type BrazilHolidayRow = { date: string; name: string };

export type AgendaIntakeResult = {
  /** Operação reconhecida: criar, remarcar, desmarcar ou renomear. */
  action: "create" | "reschedule" | "cancel" | "rename" | null;
  created: Array<{ id: string; patientName: string; startAt: string; endAt: string }>;
  rescheduled: Array<{
    id: string;
    patientName: string;
    previousStartAt: string;
    startAt: string;
    endAt: string;
  }>;
  cancelled: Array<{ id: string; patientName: string; startAt: string }>;
  renamed: Array<{
    id: string;
    previousName: string;
    patientName: string;
    startAt: string;
  }>;
  errors: string[];
  newPatientNames: string[];
  issues: Array<{ message: string; suggestedSlots?: SuggestedSlotRow[] }>;
  summary: string | null;
  confidenceOverall: number | null;
};

export type DocumentTemplateRow = {
  id: string;
  documentType: string;
  label: string | null;
  fileUrl: string;
  fileType: string;
  createdAt: string;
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

export async function fetchPatients(search?: string): Promise<PatientSummary[]> {
  const q = search?.trim() ? `?q=${encodeURIComponent(search.trim())}` : "";
  const data = await apiFetch<{ patients: PatientSummary[] }>(`/patients${q}`);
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
  patientId?: string;
  newPatientName?: string;
  startAt: string;
  endAt: string;
  title?: string;
  confirmationStatus?: string;
}): Promise<{ id: string; createdPatient: boolean }> {
  return apiFetch("/agenda/appointments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function updateAppointment(
  appointmentId: string,
  body: {
    patientId?: string;
    newPatientName?: string;
    startAt?: string;
    endAt?: string;
    title?: string | null;
    status?: string;
    confirmationStatus?: string;
  },
): Promise<{ id: string; becameCompleted: boolean }> {
  return apiFetch(`/agenda/appointments/${appointmentId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchAgendaPatients(): Promise<AgendaPatientOption[]> {
  const data = await apiFetch<{ patients: AgendaPatientOption[] }>("/agenda/patients");
  return data.patients;
}

export async function fetchAgendaHolidays(year: number): Promise<BrazilHolidayRow[]> {
  const data = await apiFetch<{ holidays: BrazilHolidayRow[] }>(`/agenda/holidays?year=${year}`);
  return data.holidays;
}

export async function submitAgendaIntake(formData: FormData): Promise<AgendaIntakeResult> {
  return apiFetchMultipart<AgendaIntakeResult>("/agenda/intake", formData);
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

export async function fetchDocumentTemplates(): Promise<DocumentTemplateRow[]> {
  const data = await apiFetch<{ templates: DocumentTemplateRow[] }>("/documents/templates");
  return data.templates;
}

export async function reviseDocumentDraft(body: {
  content: string;
  documentType: string;
  patientId?: string;
  hasMergedAudioOrFileSections?: boolean;
}): Promise<{ body: string; usedEvolutionContext: boolean }> {
  return apiFetch("/documents/revise", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function extractDocumentSummary(body: {
  patientId: string;
  documentType: string;
}): Promise<{ body: string }> {
  return apiFetch("/documents/extract-summary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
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

export type EvolutionCopyDraft = {
  evolutionId: string;
  dateLabel: string;
  preview: string;
  content: string;
  examsAnalysis?: string;
  queixa?: string;
  diagnostico?: string;
  conduta?: string;
  professionalActions?: { v: 1; items: unknown[] };
  patientHandout?: { v: 1; bullets: string[]; summary?: string };
  medicationsAndSupplements?: { v: 1; items: unknown[]; summary?: string };
  clinicalMeta?: Record<string, string | undefined>;
};

export type AppointmentEvolutionBootstrap = {
  appointmentId: string;
  patientId: string;
  patientName: string;
  slotLabel: string;
  attendanceDatePtBr: string;
  canStartEvolution: boolean;
  blockReason?: string;
};

export type PatientExamItem = {
  id: string;
  patientId: string;
  title: string | null;
  fileUrl: string;
  fileType: string;
  aiSummary: string | null;
  source: string;
  documentType: string | null;
  createdAt: string;
};

export async function fetchLastEvolutionCopy(
  patientId: string,
): Promise<EvolutionCopyDraft | null> {
  const data = await apiFetch<{ draft: EvolutionCopyDraft | null }>(
    `/patients/${patientId}/last-evolution-copy`,
  );
  return data.draft;
}

export async function fetchAppointmentEvolutionBootstrap(
  appointmentId: string,
): Promise<AppointmentEvolutionBootstrap> {
  const data = await apiFetch<{ bootstrap: AppointmentEvolutionBootstrap }>(
    `/agenda/appointments/${appointmentId}/evolution-bootstrap`,
  );
  return data.bootstrap;
}

export async function fetchPatientExams(patientId: string): Promise<PatientExamItem[]> {
  const data = await apiFetch<{ exams: PatientExamItem[] }>(`/patients/${patientId}/exams`);
  return data.exams;
}

export async function saveEvolutionReview(body: {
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
}): Promise<SaveEvolutionResponse> {
  return apiFetch<SaveEvolutionResponse>("/evolution/save", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function generateEvolutionPdf(body: {
  patientName: string;
  patientAge?: string;
  patientDiagnosis?: string;
  attendanceDate?: string;
  queixa?: string;
  diagnostico?: string;
  conduta?: string;
  content: string;
  examsAnalysis?: string;
}): Promise<{ pdfBase64: string; fileName: string }> {
  return apiFetch("/evolution/pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
