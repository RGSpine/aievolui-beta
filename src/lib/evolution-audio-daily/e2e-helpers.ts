import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getPlanLimits } from "@/lib/plan-limits";
import { getEvolutionJobForUser } from "@/server/services/evolution-jobs";
import { EVOLUTION_ASYNC_POLL_INTERVAL_MS } from "@/lib/evolution-async-client";
import { hasUsableEvolutionTranscription } from "@/lib/evolution-long-audio";
import { createSupabaseAdminClient } from "@/lib/supabase-server";

export type E2EUserContext = {
  dbUserId: string;
  authUserId: string;
  email: string;
  plan: string | null;
  /** Conta descartável criada pela suite — nunca um cliente real. */
  dedicated: boolean;
};

export type StepResult = {
  id: string;
  ok: boolean;
  detail: string;
  ms?: number;
};

/** E-mail das contas descartáveis da suite diária (cron usa o mesmo prefixo). */
export const E2E_DEDICATED_EMAIL_DOMAIN = "e2e.aievolui.invalid";
export const E2E_DEDICATED_EMAIL_PREFIX = "audio-suite+";

/** Bucket privado da suite — nunca o storage do app. */
export const E2E_BUCKET = "e2e-evolution-audio";

export function record(steps: StepResult[], id: string, ok: boolean, detail: string, ms?: number) {
  steps.push({ id, ok, detail, ms });
}

function e2eBucket() {
  return process.env.E2E_SUPABASE_BUCKET?.trim() || E2E_BUCKET;
}

/**
 * Utilizador E2E:
 * - `E2E_TEST_EMAIL` explícito só é aceito em staging (`E2E_DEDICATED_USER=1`).
 * - Padrão e produção: conta descartável criada aqui. Nenhum cliente real recebe
 *   jobs, áudio no Storage nem banner "Áudio na fila de processamento".
 */
export async function resolveE2EUser(): Promise<E2EUserContext | null> {
  const emailHint = process.env.E2E_TEST_EMAIL?.trim().toLowerCase();
  if (emailHint && process.env.E2E_DEDICATED_USER === "1") {
    const user = await prisma.user.findFirst({
      where: { email: { equals: emailHint, mode: "insensitive" } },
      select: { id: true, email: true, plan: true, authUserId: true },
    });
    if (!user?.email || !user.authUserId?.trim()) return null;
    return {
      dbUserId: user.id,
      authUserId: user.authUserId.trim(),
      email: user.email,
      plan: user.plan,
      dedicated: true,
    };
  }

  const url = process.env.SUPABASE_URL?.trim();
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRole) return null;

  const email = `${E2E_DEDICATED_EMAIL_PREFIX}${Date.now()}-${randomUUID().slice(0, 8)}@${E2E_DEDICATED_EMAIL_DOMAIN}`;
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    password: randomUUID(),
    user_metadata: { full_name: "Suite diária de áudio (descartável)", e2e: true },
  });
  if (error || !data.user?.id) {
    throw new Error(error?.message ?? "Falha ao criar utilizador E2E");
  }

  const authUserId = data.user.id;
  await prisma.user.create({
    data: {
      id: authUserId,
      authUserId,
      email,
      name: "Suite diária de áudio (descartável)",
      plan: "PREMIUM",
      accountStatus: "ACTIVE",
      basicoCheckoutRequired: false,
      isBlocked: true,
      isInfluencer: false,
    },
  });

  return {
    dbUserId: authUserId,
    authUserId,
    email,
    plan: "PREMIUM",
    dedicated: true,
  };
}

/** Remove a conta descartável: cascata no Prisma + usuário no Supabase Auth. */
export async function discardE2EUser(ctx: E2EUserContext | null): Promise<void> {
  if (!ctx?.dedicated) return;
  try {
    await prisma.user.delete({ where: { id: ctx.dbUserId } });
  } catch {
    /* já removido */
  }
  try {
    await createSupabaseAdminClient().auth.admin.deleteUser(ctx.authUserId);
  } catch {
    /* já removido */
  }
}

export async function uploadWavToDirectStorage(
  dbUserId: string,
  wav: Buffer,
): Promise<{ storagePath: string; sizeBytes: number; contentType: string }> {
  const bucket = e2eBucket();
  const storagePath = `${dbUserId}/${randomUUID()}.wav`;
  const admin = createSupabaseAdminClient();
  try {
    await admin.storage.createBucket(bucket, { public: false });
  } catch {
    /* já existe */
  }
  const { error } = await admin.storage
    .from(bucket)
    .upload(storagePath, new Uint8Array(wav), { contentType: "audio/wav", upsert: true });
  if (error) {
    throw new Error(`Upload Storage E2E falhou: ${error.message}`);
  }
  return { storagePath, sizeBytes: wav.length, contentType: "audio/wav" };
}

export async function removeWavFromStorage(storagePath: string): Promise<void> {
  if (!storagePath.trim()) return;
  try {
    await createSupabaseAdminClient().storage.from(e2eBucket()).remove([storagePath]);
  } catch {
    /* best-effort */
  }
}

export async function removeE2EJob(jobId: string, storagePath: string | null): Promise<void> {
  try {
    await prisma.evolutionProcessingJob.delete({ where: { id: jobId } });
  } catch {
    /* já removido */
  }
  if (storagePath) await removeWavFromStorage(storagePath);
}

export async function pollJobUntilTerminal(
  jobId: string,
  userId: string,
  maxAttempts = 120,
): Promise<{ status: string; result?: unknown; error?: string }> {
  for (let i = 0; i < maxAttempts; i++) {
    const job = await getEvolutionJobForUser(jobId, userId);
    if (!job.ok) throw new Error(job.message);
    if (job.payload.status === "SUCCEEDED") {
      return { status: "SUCCEEDED", result: job.payload.result };
    }
    if (job.payload.status === "FAILED") {
      return { status: "FAILED", error: job.payload.error };
    }
    await new Promise((r) => setTimeout(r, EVOLUTION_ASYNC_POLL_INTERVAL_MS));
  }
  throw new Error(`Polling expirou após ${maxAttempts} tentativas`);
}

export function proMaxAudioSeconds(): number {
  const limits = getPlanLimits("PREMIUM", null, false);
  return Math.max(1, Math.round(limits.maxAudioMinutes * 60));
}

export async function findStuckEvolutionJobs(staleMinutes = 30) {
  const cutoff = new Date(Date.now() - staleMinutes * 60 * 1000);
  return prisma.evolutionProcessingJob.findMany({
    where: {
      status: { in: ["QUEUED", "PROCESSING"] },
      createdAt: { lt: cutoff },
    },
    orderBy: { createdAt: "asc" },
    take: 20,
    select: {
      id: true,
      status: true,
      createdAt: true,
      startedAt: true,
      errorMessage: true,
      user: { select: { email: true } },
    },
  });
}

export async function signInSupabaseForPlaywright(): Promise<{
  accessToken: string;
  refreshToken: string;
} | null> {
  const url = process.env.SUPABASE_URL?.trim();
  const anon = process.env.SUPABASE_ANON_KEY?.trim();
  const email = process.env.E2E_TEST_EMAIL?.trim();
  const password = process.env.E2E_TEST_PASSWORD?.trim();
  if (!url || !anon || !email || !password) return null;

  const client = createClient(url, anon);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    throw new Error(error?.message ?? "Login E2E falhou");
  }
  return {
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
  };
}

export function assertTranscriptionIfPresent(result: unknown): boolean {
  if (!result || typeof result !== "object") return false;
  return hasUsableEvolutionTranscription(result as Record<string, string>);
}
