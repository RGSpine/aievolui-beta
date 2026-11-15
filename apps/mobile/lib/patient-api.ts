import { API_BASE_URL, appOrigin } from "@/lib/config";
import { getAccessToken } from "@/lib/auth";
import { getHealthProfileId, setHealthProfileId } from "@/lib/health-profile";
import { ApiClientError } from "@/lib/api-client";

type ApiSuccess<T> = { ok: true; data: T };
type ApiError = { ok: false; error: { code: string; message: string } };

async function authHeaders(): Promise<Record<string, string>> {
  const token = await getAccessToken();
  if (!token) {
    throw new ApiClientError("Sessão expirada. Faça login novamente.", "UNAUTHORIZED", 401);
  }
  const profileId = await getHealthProfileId();
  return {
    Accept: "application/json",
    Authorization: `Bearer ${token}`,
    ...(profileId ? { "x-health-profile-id": profileId } : {}),
  };
}

async function parseV1<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => null)) as ApiSuccess<T> | ApiError | null;
  if (!body || typeof body !== "object" || !("ok" in body)) {
    throw new ApiClientError(`Erro HTTP ${res.status}`, "INVALID_RESPONSE", res.status);
  }
  if (!body.ok) {
    throw new ApiClientError(body.error.message, body.error.code, res.status);
  }
  return body.data;
}

async function patientFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = await authHeaders();
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { ...headers, ...(init?.headers ?? {}) },
  });
  return parseV1<T>(res);
}

export type { AppAudience } from "@/lib/audience";

export { fetchWhoami } from "@/lib/audience";

export type PatientHome = {
  firstName: string;
  activeProfileName: string;
  relationship: string | null;
  profileComplete: boolean;
  healthProfileId: string;
  profiles: Array<{
    id: string;
    name: string;
    relationship: string | null;
    isPrimary: boolean;
  }>;
};

export async function fetchPatientHome(): Promise<PatientHome> {
  const raw = await patientFetch<Record<string, unknown>>("/patient/home");
  const healthProfileId =
    (typeof raw.healthProfileId === "string" && raw.healthProfileId) ||
    (typeof raw.profileId === "string" && raw.profileId) ||
    "";
  if (healthProfileId) await setHealthProfileId(healthProfileId);
  return {
    firstName: typeof raw.firstName === "string" ? raw.firstName : "paciente",
    activeProfileName:
      typeof raw.activeProfileName === "string" ? raw.activeProfileName : "",
    relationship: typeof raw.relationship === "string" ? raw.relationship : null,
    profileComplete: Boolean(raw.profileComplete),
    healthProfileId,
    profiles: Array.isArray(raw.profiles)
      ? (raw.profiles as PatientHome["profiles"])
      : [],
  };
}

export type PatientMapSnapshot = {
  profileComplete: boolean;
  healthProfileId: string;
  healthPanorama: string | null;
  tasks: Array<{
    id: string;
    title: string;
    type: string;
    isCompleted: boolean;
    scheduledTime: string | null;
  }>;
  consultations: Array<{
    id: string;
    createdAt: string;
    translatedExplanation: string;
    professionalName: string | null;
    specialty: string | null;
    recommendations: string[];
    attentionPoints: string[];
    orientations: string[];
  }>;
  upcomingAppointments: Array<{
    id: string;
    datetime: string;
    professionalName: string;
    specialty: string | null;
  }>;
  pastAppointments: Array<{
    id: string;
    datetime: string;
    professionalName: string;
    specialty: string | null;
  }>;
  todayCheck: {
    waterMl: number | null;
    sleepMinutes: number | null;
    sleepQuality: number | null;
    activityMinutes: number | null;
  } | null;
  journalEntries: Array<{ id: string; body: string; createdAt: string }>;
  careTimeline: Array<{ id: string; kind: string; at: string; title: string; body: string }>;
  shareCandidates: Array<{
    professionalProfileId: string;
    name: string;
    specialty: string | null;
    shared: boolean;
  }>;
};

export async function fetchPatientMap(section: string): Promise<PatientMapSnapshot> {
  const data = await patientFetch<PatientMapSnapshot>(
    `/patient/map?section=${encodeURIComponent(section)}`,
  );
  if (data.healthProfileId) await setHealthProfileId(data.healthProfileId);
  return data;
}

export type PatientChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Array<{ id: string; title: string; url: string }>;
  professionalSuggestions?: Array<{ name: string; specialty: string | null; reason: string }>;
};

export function fetchPatientChat() {
  return patientFetch<{ messages: PatientChatMessage[] }>("/patient/chat");
}

export function sendPatientChat(text: string) {
  return patientFetch<{ messages: PatientChatMessage[] }>("/patient/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}

export function addPatientJournal(body: string) {
  return patientFetch<{ entries: PatientMapSnapshot["journalEntries"] }>("/patient/journal", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ body }),
  });
}

export function savePatientCheck(body: {
  waterMl?: number | null;
  sleepMinutes?: number | null;
  sleepQuality?: number | null;
  activityMinutes?: number | null;
}) {
  return patientFetch("/patient/check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function togglePatientTask(taskId: string, isCompleted: boolean) {
  return patientFetch("/patient/tasks", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ taskId, isCompleted }),
  });
}

export function setPatientShare(professionalProfileId: string, shared: boolean) {
  return patientFetch<{ candidates: PatientMapSnapshot["shareCandidates"] }>("/patient/share", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ professionalProfileId, shared }),
  });
}

export type VitrineProfessional = {
  profileId: string;
  name: string;
  organizationLabel: "Consultório" | "Clínica" | null;
  profession: string | null;
  publicHeadline: string | null;
  averagePrice: number | null;
  city: string | null;
  state: string | null;
  neighborhood: string | null;
  specialties: string[];
  agendaOpen: boolean;
  openings: Array<{ startAt: string; endAt: string }>;
  slots: Array<{
    id: string;
    datetime: string;
    endAt: string;
    yieldActive: boolean;
    effectivePrice: number;
  }>;
};

export type VitrineOverview = {
  profileComplete: boolean;
  professions: string[];
  professionals: VitrineProfessional[];
};

export function fetchPatientVitrine(params?: { profession?: string; day?: string }) {
  const q = new URLSearchParams();
  if (params?.profession) q.set("profession", params.profession);
  if (params?.day) q.set("day", params.day);
  const suffix = q.toString() ? `?${q}` : "";
  return patientFetch<VitrineOverview>(`/patient/vitrine${suffix}`);
}

export function bookPatientVitrineOpening(profileId: string, startAt: string) {
  return patientFetch<{ booked: true; type: "opening" }>("/patient/vitrine", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "opening", profileId, startAt }),
  });
}

export function bookPatientVitrineSlot(slotId: string) {
  return patientFetch<{ booked: true; type: "slot" }>("/patient/vitrine", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "slot", slotId }),
  });
}

export async function submitPatientIntake(formData: FormData): Promise<void> {
  const headers = await authHeaders();
  const res = await fetch(`${appOrigin()}/api/b2c/health-intake`, {
    method: "POST",
    headers,
    body: formData,
  });
  const body = (await res.json().catch(() => null)) as { error?: string; success?: boolean } | null;
  if (!res.ok || body?.success === false) {
    throw new ApiClientError(body?.error || "Não foi possível registrar a consulta.", "INTAKE_FAILED", res.status);
  }
}
