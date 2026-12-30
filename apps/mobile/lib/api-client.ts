import { API_BASE_URL } from "@/lib/config";
import { forceRefreshAccessToken, getAccessToken } from "@/lib/auth";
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

async function authorizedFetch(path: string, init?: RequestInit, token?: string): Promise<Response> {
  const accessToken = token ?? (await getAccessToken());
  if (!accessToken) {
    throw new ApiClientError("Sessão expirada. Faça login novamente.", "UNAUTHORIZED", 401);
  }

  const deviceHeaders = await getDeviceIdHeader().catch(() => ({}));
  const intraHeaders = await getIntraUserHeaders().catch(() => ({}));

  return fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      ...deviceHeaders,
      ...intraHeaders,
      ...(init?.headers ?? {}),
    },
  });
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let res = await authorizedFetch(path, init);
  if (res.status === 401) {
    const refreshed = await forceRefreshAccessToken();
    if (refreshed) {
      res = await authorizedFetch(path, init, refreshed);
    }
  }
  return parseApiResponse<T>(res);
}

async function apiFetchMultipart<T>(path: string, formData: FormData): Promise<T> {
  const run = (token?: string) =>
    authorizedFetch(
      path,
      {
        method: "POST",
        // Não definir Content-Type: o runtime define boundary do multipart.
        body: formData,
        headers: {},
      },
      token,
    );

  let res = await run();
  if (res.status === 401) {
    const refreshed = await forceRefreshAccessToken();
    if (refreshed) {
      res = await run(refreshed);
    }
  }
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
  clinicLogoUrl: string | null;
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

export type FiscalRegime = "PF_CARNE_LEAO" | "PJ_SIMPLES" | "PJ_PRESUMIDO" | "UNSPECIFIED";

export type FiscalProfile = {
  fiscalRegime: FiscalRegime;
  professionalCpfMasked: string;
  professionalCnpjMasked: string;
  carneLeaoOccupationCode: string | null;
  profession: string | null;
  nfseServiceCode: string | null;
  nfseIssAliquotaPercent: number | null;
  issuerRazaoSocial: string | null;
  issuerInscricaoMunicipal: string | null;
  issuerCodigoMunicipio: string | null;
  issuerAddressLogradouro: string | null;
  issuerAddressNumero: string | null;
  issuerAddressBairro: string | null;
  issuerAddressCidade: string | null;
  issuerAddressUf: string | null;
  issuerAddressCep: string | null;
  issuerSetupOnWeb: boolean;
  webProfileUrl: string;
};

export type PlansCatalog = {
  currentPlan: string | null;
  currentPlanLabel: string;
  hasActiveSubscription: boolean;
  billing: {
    managedOnWeb: true;
    subscriptionUrl: string;
    checkoutNote: string;
  };
  segments: {
    INDIVIDUAL: PlanCatalogCard[];
    CLINICA: PlanCatalogCard[];
  };
};

export type PlanCatalogCard = {
  id: string;
  name: string;
  monthly: string;
  annualPerMonth: string;
  annualTotal: string;
  features: string[];
  featured?: boolean;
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

export type PatientMetrics = {
  eva?: number[];
  peso?: number[];
  amplitude?: number[];
  humor?: string[];
  adesao?: string[];
  [key: string]: unknown;
};

export type PatientDetail = {
  id: string;
  name: string;
  age: string | null;
  diagnosis: string | null;
  history: string | null;
  clinicalSummary: string | null;
  clinicalCaseHighlights: string[] | null;
  metrics?: PatientMetrics | null;
  lastVisit: string | null;
  evolutionCount: number;
  pendingProfessionalActionsCount: number;
  agendaColor?: string | null;
  resolvedAgendaColor?: string | null;
  latestProfessionalActions?: { v: 1; items: { label: string; completed?: boolean }[] } | null;
  latestPatientHandout?: {
    v: 1;
    summary?: string;
    bullets: string[];
  } | null;
  evolutions: PatientEvolutionSummary[];
};

export type PatientPurchaseRow = {
  purchase: {
    id: string;
    type: "SINGLE" | "PACKAGE";
    serviceName: string;
    agreedPriceCents: number;
    purchasedAt: string;
    sessionCountTotal: number;
    notes: string | null;
  };
  pendingCount: number;
  consumedCount: number;
  hasIncomePayment: boolean;
  sessions: Array<{
    id: string;
    sequence: number;
    status: string;
    allocatedPriceCents: number;
    consumedAt: string | null;
  }>;
};

export type RecurringExpenseRow = {
  id: string;
  name: string;
  amountCents: number;
  category: string | null;
  method: string;
  frequency: string;
  anchorDay: number;
  active: boolean;
  notes: string | null;
};

export type AgendaReportResult = {
  recognized: boolean;
  reportKind: string;
  answer: string;
  transcript: string | null;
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
  priceCents?: number | null;
  visitKind?: string | null;
  notes?: string | null;
};

export type TreatmentBatchCandidate = {
  purchaseId: string;
  patientId: string;
  patientName: string;
  serviceName: string;
  purchasedAt: string;
  agreedPriceCents: number;
  sessionCountTotal: number;
  schedulableCount: number;
  schedulableValueCents: number;
  sessions: Array<{ id: string; sequence: number; allocatedPriceCents: number }>;
};

export type SimilarPatientHit = {
  id: string;
  name: string;
  age: string | null;
  diagnosis: string | null;
  evolutionCount: number;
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

export function updateMeProfile(body: {
  name: string;
  phone?: string;
  profession: string;
  councilType: string;
  councilNumber?: string;
  officeAddress?: string;
}) {
  return apiFetch<MeProfile>("/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function uploadClinicLogo(formData: FormData): Promise<{ clinicLogoUrl: string | null }> {
  return apiFetchMultipart<{ clinicLogoUrl: string | null }>("/me/logo", formData);
}

export async function removeClinicLogo(): Promise<{ clinicLogoUrl: null }> {
  return apiFetch<{ clinicLogoUrl: null }>("/me/logo", { method: "DELETE" });
}

export function fetchFiscalProfile() {
  return apiFetch<FiscalProfile>("/me/fiscal");
}

export function updateFiscalProfile(body: Record<string, unknown>) {
  return apiFetch<FiscalProfile & { saved?: boolean }>("/me/fiscal", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function fetchPlansCatalog() {
  return apiFetch<PlansCatalog>("/plans");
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

export async function togglePatientActionItem(
  patientId: string,
  itemIndex: number,
): Promise<{ items: Array<{ label: string; completed: boolean }> }> {
  return apiFetch(`/patients/${patientId}/action-items/toggle`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ itemIndex }),
  });
}

export async function fetchAppointments(start: string, end: string): Promise<AppointmentRow[]> {
  const q = new URLSearchParams({ start, end });
  const data = await apiFetch<{ appointments: AppointmentRow[] }>(`/agenda/appointments?${q}`);
  return data.appointments;
}

export type GoogleCalendarStatus = {
  connected: boolean;
  hasCalendarScope: boolean;
  needsReconnect: boolean;
  oauthConfigured: boolean;
  integrationEnabled: boolean;
  lastSyncedAt: string | null;
  message: string | null;
  connectWebPath: string;
  connectWebUrlHint: string;
  manualSyncEligible: boolean;
  manualSyncPending: boolean;
  manualSyncEmail: string | null;
};

export function fetchGoogleCalendarStatus() {
  return apiFetch<GoogleCalendarStatus>("/agenda/google-calendar");
}

export function postGoogleCalendarAction(
  body:
    | { action: "disconnect" }
    | { action: "import" }
    | { action: "sync" }
    | { action: "request_manual"; googleEmail: string },
) {
  return apiFetch<{
    ok?: boolean;
    imported?: number;
    updated?: number;
    skipped?: number;
    pushed?: number;
    errors?: string[];
    message?: string | null;
  }>("/agenda/google-calendar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function createAppointment(body: {
  patientId?: string;
  newPatientName?: string;
  startAt: string;
  endAt: string;
  title?: string;
  confirmationStatus?: string;
  priceCents?: number | null;
  notes?: string | null;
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
    priceCents?: number | null;
    notes?: string | null;
  },
): Promise<{ id: string; becameCompleted: boolean }> {
  return apiFetch(`/agenda/appointments/${appointmentId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchTreatmentBatchCandidates(patientId?: string) {
  const q = patientId ? `?patientId=${encodeURIComponent(patientId)}` : "";
  const data = await apiFetch<{ candidates: TreatmentBatchCandidate[] }>(
    `/agenda/treatment-batch${q}`,
  );
  return data.candidates;
}

export async function generateTreatmentBatch(body: {
  purchaseId: string;
  firstStartAt: string;
  durationMinutes?: number;
  intervalDays?: number;
  timezoneAtBooking?: string;
  careSetting?: string;
  notes?: string | null;
  maxSessions?: number;
}): Promise<{ createdCount: number; createdIds: string[] }> {
  return apiFetch("/agenda/treatment-batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchSimilarPatients(name: string): Promise<SimilarPatientHit[]> {
  const q = name.trim();
  if (q.length < 2) return [];
  const data = await apiFetch<{ similarPatients: SimilarPatientHit[] }>(
    `/patients/similar?q=${encodeURIComponent(q)}`,
  );
  return data.similarPatients;
}

export async function askAgendaReport(formData: FormData): Promise<AgendaReportResult> {
  return apiFetchMultipart<AgendaReportResult>("/agenda/report", formData);
}

export async function updatePatientAgendaColor(
  patientId: string,
  agendaColor: string | null,
): Promise<{ agendaColor: string | null; resolvedAgendaColor: string }> {
  return apiFetch(`/patients/${patientId}/agenda-color`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agendaColor }),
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

export async function uploadDocumentTemplate(params: {
  documentType: string;
  label?: string;
  uri: string;
  fileName: string;
  mimeType: string;
}): Promise<DocumentTemplateRow[]> {
  const formData = new FormData();
  formData.append("documentType", params.documentType);
  if (params.label?.trim()) formData.append("label", params.label.trim());
  formData.append("file", {
    uri: params.uri,
    name: params.fileName,
    type: params.mimeType,
  } as unknown as Blob);

  const data = await apiFetchMultipart<{ templates: DocumentTemplateRow[] }>(
    "/documents/templates",
    formData,
  );
  return data.templates;
}

export function deleteDocumentTemplate(templateId: string) {
  return apiFetch<{ id: string }>(
    `/documents/templates?id=${encodeURIComponent(templateId)}`,
    { method: "DELETE" },
  );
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
  examId: string | null;
  emailSent?: boolean;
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
  /** URL com JWT anexado, para `Linking.openURL` (bucket privado). */
  fileUrlWithToken?: string;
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

export type VisualMetricRow = {
  id: string;
  patientId: string;
  name: string;
  value: number;
  date: string;
  isAutoGenerated: boolean;
  unit: string | null;
  reasoning: string | null;
};

export async function fetchPatientVisualMetrics(
  patientId: string,
): Promise<VisualMetricRow[]> {
  const data = await apiFetch<{ metrics: VisualMetricRow[] }>(
    `/patients/${encodeURIComponent(patientId)}/metrics`,
  );
  return data.metrics;
}

export function createPatientVisualMetric(
  patientId: string,
  body: { name: string; value: number; date: string; isAutoGenerated?: boolean },
) {
  return apiFetch<{ metric: VisualMetricRow }>(
    `/patients/${encodeURIComponent(patientId)}/metrics`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

export function deletePatientVisualMetric(patientId: string, metricId: string) {
  return apiFetch<{ id: string }>(
    `/patients/${encodeURIComponent(patientId)}/metrics?id=${encodeURIComponent(metricId)}`,
    { method: "DELETE" },
  );
}

export type PatientFiscalSummary = {
  cpfMasked: string;
  payerCpfMasked: string;
  hasConsent: boolean;
};

export function fetchPatientFiscal(patientId: string) {
  return apiFetch<PatientFiscalSummary>(
    `/patients/${encodeURIComponent(patientId)}/fiscal`,
  );
}

export function updatePatientFiscal(
  patientId: string,
  body: { cpf?: string; payerCpf?: string; fiscalConsent: boolean },
) {
  return apiFetch<PatientFiscalSummary>(`/patients/${encodeURIComponent(patientId)}/fiscal`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export type FiscalExportTransaction = {
  id: string;
  kind: "INCOME" | "EXPENSE";
  amountCents: number;
  occurredAt: string;
  method: string;
  description: string | null;
  patientId: string | null;
  patientName: string | null;
  fiscalExportStatus: string;
  fiscal: {
    status: string;
    missingFields: string[];
    needsReexport: boolean;
    canExportReceitaSaude: boolean;
    canPreviewNfse: boolean;
    canEmitNfse: boolean;
    canCancelNfse: boolean;
    nfseCancelRequested: boolean;
    nfseDocumentStatus: string | null;
  };
};

export async function fetchFiscalExportTransactions(
  startIso: string,
  endIso: string,
): Promise<FiscalExportTransaction[]> {
  const data = await apiFetch<{ transactions: FiscalExportTransaction[] }>(
    `/finances/fiscal-export?start=${encodeURIComponent(startIso)}&end=${encodeURIComponent(endIso)}`,
  );
  return data.transactions;
}

export function exportReceitaSaudeCsv(transactionIds: string[]) {
  return apiFetch<{
    csvBase64: string;
    filename: string;
    warnings: string[];
    exportedCount: number;
  }>("/finances/fiscal-export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transactionIds }),
  });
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

export type ClinicalChatPatient = {
  id: string;
  name: string;
  evolutionCount: number;
  lastVisit: string | null;
  clinicalSummary: string | null;
};

export type ClinicalChatCitation = {
  id: string;
  title: string;
  url: string;
  authors?: string | null;
  year?: number | null;
  snippet?: string | null;
  source: "consensus" | "perplexity" | "pubmed";
  studyType?: string | null;
  journal?: string | null;
};

export type ClinicalChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  citations?: ClinicalChatCitation[];
};

export type ClinicalChatQuota = {
  usedThisMonth: number;
  limitThisMonth: number | null;
  remaining: number | null;
  unlimited: boolean;
};

export type ClinicalChatSession = {
  patient: { id: string; name: string; evolutionCount: number };
  messages: ClinicalChatMessage[];
  sessionId: string | null;
  meta: {
    aiContextMessageLimit: number;
    storedMessageLimit: number;
    retentionMonths: number;
    messageCount: number;
  };
};

export type ClinicalChatReply = {
  assistantMessage: string;
  transcript: string | null;
  sessionId: string;
  citations: ClinicalChatCitation[];
  evidenceSearchUsed: boolean;
  evidenceQuotaExceeded: boolean;
  examAnalysisUsed: boolean;
  evidenceQuota: ClinicalChatQuota;
};

export async function fetchClinicalChatPatients(): Promise<ClinicalChatPatient[]> {
  const data = await apiFetch<{ patients: ClinicalChatPatient[] }>("/clinical-chat/patients");
  return data.patients;
}

export async function fetchClinicalChatQuota(): Promise<ClinicalChatQuota> {
  const data = await apiFetch<{ quota: ClinicalChatQuota }>("/clinical-chat/quota");
  return data.quota;
}

export async function fetchClinicalChatSession(patientId: string): Promise<ClinicalChatSession> {
  return apiFetch<ClinicalChatSession>(`/clinical-chat/sessions/${patientId}`);
}

export async function clearClinicalChatSession(patientId: string): Promise<void> {
  await apiFetch(`/clinical-chat/sessions/${patientId}`, { method: "DELETE" });
}

export async function sendClinicalChatMessage(body: {
  patientId: string;
  text: string;
}): Promise<ClinicalChatReply> {
  return apiFetch<ClinicalChatReply>("/clinical-chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function sendClinicalChatAudio(formData: FormData): Promise<ClinicalChatReply> {
  return apiFetchMultipart<ClinicalChatReply>("/clinical-chat", formData);
}

export type ClinicalRecommendations = {
  items: Array<ClinicalChatCitation & { matchedTopic?: string | null }>;
  rationale: string | null;
  generatedAt: string;
  fromCache: boolean;
  profileTags: string[];
  sessionsAnalyzed: number;
};

export function fetchClinicalRecommendations(refresh = false) {
  const q = refresh ? "?refresh=true" : "";
  return apiFetch<ClinicalRecommendations>(`/clinical-chat/recommendations${q}`);
}

export type SupportMeta = {
  prioritySupport: boolean;
  prioritySlaLabel: string;
  whatsappUrl: string | null;
  categories: Array<{ value: string; label: string }>;
};

export function fetchSupportMeta() {
  return apiFetch<SupportMeta>("/support");
}

export function sendSupportMessage(body: {
  category: "feedback" | "bug" | "duvida" | "reclamacao" | "sugestao";
  subject: string;
  message: string;
}) {
  return apiFetch<{ sent: true }>("/support", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export type FinanceAccess = {
  role: "ADMIN" | "MEMBER";
  canManagePatientServices: boolean;
  isTeamPlan: boolean;
};

export type FinanceReport = {
  label: string;
  totals: {
    grossIncomeCents: number;
    totalExpenseCents: number;
    netCents: number;
    transactionCount: number;
  };
};

export type FinanceTransaction = {
  id: string;
  kind: "INCOME" | "EXPENSE";
  amountCents: number;
  occurredAt: string;
  method: string;
  description: string | null;
  patientName: string | null;
};

export type FinanceOverview = {
  access: FinanceAccess;
  periodLabel: string;
  report: FinanceReport | null;
  transactions: FinanceTransaction[];
};

export function fetchFinanceOverview(preset = "MONTH") {
  return apiFetch<FinanceOverview>(`/finances?preset=${encodeURIComponent(preset)}`);
}

export type StatsOverview = {
  plan: string;
  starterPlus: boolean;
  detailed: {
    totalEvolutions: number;
    totalPatients: number;
    periodStats: {
      lastWeek: number;
      lastMonth: number;
      lastQuarter: number;
      lastSemester: number;
      lastYear: number;
      allTime: number;
    };
    averages: { perDay: number; perWeek: number; perMonth: number };
    streaks: {
      currentStreak: number;
      longestStreak: number;
      lastActivityDate: string | null;
    };
    dailyData: { date: string; count: number }[];
    weeklyData: { week: string; count: number }[];
    monthlyData: { month: string; count: number }[];
    achievements: {
      id: string;
      title: string;
      description: string;
      icon: string;
      unlocked: boolean;
      progress?: number;
      target?: number;
      current?: number;
    }[];
    firstEvolutionDate: string | null;
    daysSinceRegistration: number;
  };
  clinical: {
    topTags: { tag: string; count: number }[];
    totalTags: number;
    mostFrequentTag: string | null;
    monthTagCount: number;
  };
  goals: {
    goal: { id: string; type: string; target: number };
    currentProgress: number;
    progressPercent: number;
    daysRemaining: number;
  }[];
};

export function fetchStatsOverview() {
  return apiFetch<StatsOverview>("/stats");
}

export function saveStatsGoal(body: { target: number; type: "WEEKLY" | "MONTHLY" }) {
  return apiFetch<{ goal: StatsOverview["goals"][number] }>("/stats/goals", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteStatsGoal(type: "WEEKLY" | "MONTHLY") {
  return apiFetch<{ type: string }>("/stats/goals", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type }),
  });
}

export type FinanceAgentProposal = {
  model: {
    intent:
      | "register_income"
      | "register_patient_sale"
      | "register_expense"
      | "define_fixed_expense"
      | "report"
      | "unclear";
    assistantMessage: string;
    method?: "PIX" | "CASH" | "CARD" | "TRANSFER" | "OTHER" | null;
    purchaseType?: "SINGLE" | "PACKAGE" | null;
    packageSessions?: number | null;
    registerIncomePaymentGuess?: boolean | null;
    recurringFrequency?: "WEEKLY" | "MONTHLY" | "YEARLY" | null;
    recurringAnchorDay?: number | null;
    category?: string | null;
    description?: string | null;
  };
  resolvedPatientId: string | null;
  resolvedServiceId: string | null;
  suggestedAmountCents: number | null;
  suggestedOccurredYyyyMmDd: string | null;
  warnings: string[];
};

export type FinanceAgentResult = {
  proposal: FinanceAgentProposal;
  report: FinanceReport | null;
  transcript: string | null;
};

export async function askFinanceAgent(formData: FormData): Promise<FinanceAgentResult> {
  const token = await getAccessToken();
  if (!token) {
    throw new ApiClientError("Sessão expirada. Faça login novamente.", "UNAUTHORIZED", 401);
  }
  const { appOrigin } = await import("@/lib/config");
  const intra = await getIntraUserHeaders().catch(() => ({}));
  const res = await fetch(`${appOrigin()}/api/finance-agent`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...intra,
    },
    body: formData,
  });
  const body = (await res.json().catch(() => null)) as {
    success?: boolean;
    error?: string;
    async?: boolean;
    proposal?: FinanceAgentProposal;
    report?: FinanceReport | null;
    transcript?: string | null;
  } | null;
  if (body?.async) {
    throw new ApiClientError(
      "Áudio longo demais para resposta imediata. Grave um trecho mais curto.",
      "ASYNC_AUDIO",
      202,
    );
  }
  if (!res.ok || !body?.success || !body.proposal) {
    throw new ApiClientError(body?.error || "O agente não entendeu o pedido.", "FINANCE_AGENT_FAILED", res.status);
  }
  return {
    proposal: body.proposal,
    report: body.report ?? null,
    transcript: body.transcript ?? null,
  };
}

export type FinanceService = {
  id: string;
  name: string;
  description: string | null;
  defaultPriceCents: number;
  billingMode: "SESSION" | "MONTHLY";
  active: boolean;
  serviceSpaceId: string | null;
  serviceSpaceName: string | null;
  serviceSpaceColor: string | null;
};

export type FinanceServicesOverview = {
  access: FinanceAccess;
  services: FinanceService[];
};

export function fetchFinanceServices() {
  return apiFetch<FinanceServicesOverview>("/finances/services");
}

export function saveFinanceService(body: {
  id?: string;
  name: string;
  description?: string;
  defaultPriceCents: number;
  active?: boolean;
  billingMode?: "SESSION" | "MONTHLY";
}) {
  return apiFetch<{ id: string }>("/finances/services", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteFinanceService(id: string) {
  return apiFetch<{ id: string }>(`/finances/services/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function fetchPatientPurchases(patientId: string): Promise<PatientPurchaseRow[]> {
  const data = await apiFetch<{ purchases: PatientPurchaseRow[] }>(
    `/finances/purchases?patientId=${encodeURIComponent(patientId)}`,
  );
  return data.purchases;
}

export function createFinancePurchase(body: {
  patientId: string;
  professionalServiceId: string;
  type: "SINGLE" | "PACKAGE";
  agreedPriceCents: number;
  sessionCountTotal?: number;
  registerIncomePayment?: boolean;
  paymentMethod?: "PIX" | "CASH" | "CARD" | "TRANSFER" | "OTHER";
  paymentDescription?: string;
}) {
  return apiFetch<{ purchaseId: string }>("/finances/purchases", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function fetchRecurringExpenses(): Promise<RecurringExpenseRow[]> {
  const data = await apiFetch<{ expenses: RecurringExpenseRow[] }>("/finances/recurring");
  return data.expenses;
}

export function saveRecurringExpense(body: {
  name: string;
  amountCents: number;
  category?: string;
  method?: "PIX" | "CASH" | "CARD" | "TRANSFER" | "OTHER";
  frequency?: "WEEKLY" | "MONTHLY" | "YEARLY";
  anchorDay?: number;
}) {
  return apiFetch<{ id: string }>("/finances/recurring", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function setRecurringExpenseActive(id: string, active: boolean) {
  return apiFetch<{ id: string; active: boolean }>("/finances/recurring", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, active }),
  });
}

export function createFinanceTransaction(body: {
  kind: "INCOME" | "EXPENSE";
  amountCents: number;
  method: "PIX" | "CASH" | "CARD" | "TRANSFER" | "OTHER";
  description?: string;
  patientId?: string;
  category?: string;
  source?: "MANUAL" | "AGENT";
  occurredAt?: string;
}) {
  return apiFetch<{ id: string }>("/finances", {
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
