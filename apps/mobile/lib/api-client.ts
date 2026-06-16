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

  const body = (await res.json()) as ApiSuccess<T> | ApiError;

  if (!body.ok) {
    throw new ApiClientError(body.error.message, body.error.code, res.status);
  }

  return body.data;
}

export type MeProfile = {
  id: string;
  name: string | null;
  email: string | null;
  plan: { effective: string; stored: string };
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

export function fetchMe() {
  return apiFetch<MeProfile>("/me");
}

export async function fetchPatients(): Promise<PatientSummary[]> {
  const data = await apiFetch<{ patients: PatientSummary[] }>("/patients");
  return data.patients;
}
