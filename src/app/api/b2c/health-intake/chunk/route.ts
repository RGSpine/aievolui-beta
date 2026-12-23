import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireB2cPatientContext } from "@/lib/b2c/patient-session";
import { processHealthIntake } from "@/lib/b2c/health-intake";
import { getConsentState, hasActiveConsent } from "@/lib/b2c/consent";
import {
  CONSENT_REQUIRED_ERROR,
  INTAKE_CONSENT_PURPOSES,
  missingIntakeConsents,
} from "@/lib/b2c/consent-rules";
import {
  ALLOWED_B2C_AUDIO_MIME,
  MAX_B2C_AUDIO_BYTES,
  MAX_B2C_AUDIO_SECONDS,
  MAX_B2C_EXAM_BYTES,
  MAX_B2C_EXAM_FILES,
} from "@/lib/b2c/schemas";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
/** Consulta longa: janelas de transcrição + extração. Ver `transcribeLongConsultation`. */
export const maxDuration = 300;

/**
 * UPLOAD POR CHUNKS (retomável).
 *
 * Motivo: 40 min de áudio num 4G fraco é um POST de 20 MB que falha e recomeça
 * do zero. Aqui o cliente manda ~3,4 MB por vez (3 chunks de 1 MB ou 1 de 3 MB)
 * e o servidor só processa no `finalize`, quando todos os pedaços chegaram.
 *
 * Onde ficam os pedaços: `os.tmpdir()` do isolate, indexados por uploadId, com
 * TTL. NÃO é storage durável — se o isolate morrer entre pedaços, o cliente
 * recebe `resume` com o próximo índice e efetivamente recomeça do 0. Isso é
 * aceitável porque o áudio original continua em OPFS no dispositivo.
 *
 * LGPD: os pedaços ficam em disco temporário e são apagados no `finalize` (ou
 * no `DELETE`). O texto só é persistido pelo `processHealthIntake`.
 */

const TMP_PREFIX = "aievolui-intake-";
const UPLOAD_TTL_MS = 60 * 60 * 1000;
/** Tamanho máximo aceito por pedaço (o cliente manda ~1,7 MB). */
const MAX_CHUNK_BYTES = 4 * 1024 * 1024;

const metaSchema = z.object({
  uploadId: z.string().trim().min(8).max(80).regex(/^[A-Za-z0-9_-]+$/),
  totalChunks: z.number().int().min(1).max(400),
  index: z.number().int().min(0).max(399),
  mimeType: z.string().trim().min(3).max(80),
  healthProfileId: z.string().trim().min(1).max(64).optional(),
  durationSec: z.number().int().min(0).max(MAX_B2C_AUDIO_SECONDS + 60).optional(),
  speakers: z.number().int().min(2).max(3).optional(),
  totalBytes: z.number().int().min(0).max(MAX_B2C_AUDIO_BYTES).optional(),
});

async function fs() {
  return import("node:fs/promises");
}

async function osModule() {
  return import("node:os");
}

async function pathModule() {
  return import("node:path");
}

async function uploadDir(uploadId: string): Promise<string> {
  const [os, path] = await Promise.all([osModule(), pathModule()]);
  return path.join(os.tmpdir(), `${TMP_PREFIX}${uploadId}`);
}

async function chunkPath(uploadId: string, index: number): Promise<string> {
  const path = await pathModule();
  return path.join(await uploadDir(uploadId), `${String(index).padStart(5, "0")}.part`);
}

/**
 * Dono do upload (authUserId). O `uploadId` é sortudo no cliente; sem este
 * marcador qualquer conta autenticada que adivinhe o id poderia anexar
 * pedaços ou apagar o upload de outra pessoa. Gravado no 1º chunk e conferido
 * em todo POST/DELETE.
 */
async function ownerMarkerPath(uploadId: string): Promise<string> {
  const path = await pathModule();
  return path.join(await uploadDir(uploadId), ".owner");
}

async function readUploadOwner(uploadId: string): Promise<string | null> {
  const { readFile } = await fs();
  try {
    return (await readFile(await ownerMarkerPath(uploadId), "utf8")).trim() || null;
  } catch {
    return null;
  }
}

async function writeUploadOwner(uploadId: string, ownerId: string): Promise<void> {
  const { writeFile } = await fs();
  await writeFile(await ownerMarkerPath(uploadId), ownerId, "utf8");
}

/** true se o upload pertence a este usuário (ou ainda não tem dono gravado). */
async function canUseUpload(uploadId: string, ownerId: string): Promise<boolean> {
  const owner = await readUploadOwner(uploadId);
  return owner === null || owner === ownerId;
}

async function listReceivedChunks(uploadId: string): Promise<number[]> {
  const { readdir } = await fs();
  try {
    const files = await readdir(await uploadDir(uploadId));
    return files
      .filter((name) => name.endsWith(".part"))
      .map((name) => Number.parseInt(name.replace(".part", ""), 10))
      .filter((n) => Number.isFinite(n))
      .sort((a, b) => a - b);
  } catch {
    return [];
  }
}

async function cleanupOldUploads() {
  const [{ readdir, rm, stat }, os] = await Promise.all([fs(), osModule()]);
  const tmp = os.tmpdir();
  try {
    const entries = await readdir(tmp);
    const cutoff = Date.now() - UPLOAD_TTL_MS;
    await Promise.all(
      entries
        .filter((name) => name.startsWith(TMP_PREFIX))
        .map(async (name) => {
          const full = `${tmp}/${name}`;
          try {
            const info = await stat(full);
            if (info.mtimeMs < cutoff) await rm(full, { recursive: true, force: true });
          } catch {
            /* ignore */
          }
        }),
    );
  } catch {
    /* ignore */
  }
}

async function removeUpload(uploadId: string) {
  const { rm } = await fs();
  await rm(await uploadDir(uploadId), { recursive: true, force: true }).catch(
    () => undefined,
  );
}

function bufferToBase64(buffer: Buffer): string {
  return buffer.toString("base64");
}

/**
 * POST — recebe um pedaço.
 *  - `finalize=false` (padrão): grava e responde `{ received, nextIndex }`.
 *  - `finalize=true`: concatena tudo, processa e apaga.
 * Idempotente: reenviar o mesmo índice sobrescreve o arquivo.
 */
export async function POST(request: Request) {
  void cleanupOldUploads();

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Formulário inválido." }, { status: 400 });
  }

  const parsed = metaSchema.safeParse({
    uploadId: String(formData.get("uploadId") ?? ""),
    totalChunks: Number(formData.get("totalChunks") ?? 0),
    index: Number(formData.get("index") ?? -1),
    mimeType: String(formData.get("mimeType") ?? ""),
    healthProfileId: formData.get("healthProfileId")
      ? String(formData.get("healthProfileId"))
      : undefined,
    durationSec: formData.get("durationSec")
      ? Number(formData.get("durationSec"))
      : undefined,
    speakers: formData.get("speakers") ? Number(formData.get("speakers")) : undefined,
    totalBytes: formData.get("totalBytes")
      ? Number(formData.get("totalBytes"))
      : undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Metadados do upload inválidos." },
      { status: 400 },
    );
  }
  const meta = parsed.data;

  const auth = await requireB2cPatientContext({
    healthProfileId: meta.healthProfileId ?? null,
    scope: "INTAKE",
  });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  // LGPD art. 11, I: sem consentimento para guardar histórico de saúde e para
  // processar com IA, não aceitamos nem o primeiro chunk. Barrar aqui evita
  // receber 20 MB de áudio que depois não poderíamos tratar.
  const consent = await getConsentState(auth.ctx.patientId);
  const missingConsents = missingIntakeConsents(consent.statuses);
  if (missingConsents.length > 0) {
    return NextResponse.json(
      {
        error: CONSENT_REQUIRED_ERROR,
        code: "CONSENT_REQUIRED",
        missingPurposes: missingConsents,
      },
      { status: 403 },
    );
  }

  const rl = await enforceRateLimit(
    `b2c-intake-chunk:${auth.ctx.authUserId}`,
    { maxRequests: 120, windowSeconds: 60 },
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Tente em ${rl.resetIn}s.` },
      { status: 429 },
    );
  }

  // O uploadId é do cliente; o pedaço só pode ir para o upload da própria conta.
  if (!(await canUseUpload(meta.uploadId, auth.ctx.authUserId))) {
    return NextResponse.json(
      { error: "Upload não pertence a esta conta." },
      { status: 403 },
    );
  }

  const mime = meta.mimeType.split(";")[0]!.trim().toLowerCase();
  if (!mime.startsWith("audio/") && !ALLOWED_B2C_AUDIO_MIME.has(mime)) {
    return NextResponse.json(
      { error: "Formato de áudio não suportado." },
      { status: 400 },
    );
  }

  const finalize = String(formData.get("finalize") ?? "") === "true";
  const chunk = formData.get("chunk");
  const modeRaw = String(formData.get("mode") ?? "").trim();
  const mode: "audio" | "bundle" =
    modeRaw === "bundle" ? "bundle" : "audio";

  if (!finalize) {
    if (mode !== "audio") {
      return NextResponse.json(
        { error: "Anexos só podem ser enviados no finalize." },
        { status: 400 },
      );
    }
    if (!(chunk instanceof File) || chunk.size === 0) {
      return NextResponse.json({ error: "Pedaço vazio." }, { status: 400 });
    }
    if (chunk.size > MAX_CHUNK_BYTES) {
      return NextResponse.json(
        { error: `Pedaço muito grande (máx. ${Math.round(MAX_CHUNK_BYTES / 1048576)} MB).` },
        { status: 400 },
      );
    }
    const { mkdir, writeFile } = await fs();
    await mkdir(await uploadDir(meta.uploadId), { recursive: true });
    // Marca o dono só na criação; uploads legados sem marcador seguem aceitos
    // (canUseUpload trata null como "sem dono") e passam a ter dono no 1º POST.
    if ((await readUploadOwner(meta.uploadId)) === null) {
      await writeUploadOwner(meta.uploadId, auth.ctx.authUserId);
    }
    await writeFile(
      await chunkPath(meta.uploadId, meta.index),
      Buffer.from(await chunk.arrayBuffer()),
    );
    const received = await listReceivedChunks(meta.uploadId);
    return NextResponse.json({
      success: true,
      received: received.length,
      totalChunks: meta.totalChunks,
      nextIndex: received.length >= meta.totalChunks ? null : received.length,
    });
  }

  // ── finalize ──
  const received = await listReceivedChunks(meta.uploadId);
  const missing: number[] = [];
  for (let i = 0; i < meta.totalChunks; i += 1) {
    if (!received.includes(i)) missing.push(i);
  }
  if (missing.length > 0) {
    return NextResponse.json(
      {
        error: "Upload incompleto.",
        resume: { missing, nextIndex: missing[0] },
      },
      { status: 409 },
    );
  }

  const { readFile } = await fs();
  try {
    const parts = await Promise.all(
      Array.from({ length: meta.totalChunks }, async (_, i) =>
        readFile(await chunkPath(meta.uploadId, i)),
      ),
    );
    const buffer = Buffer.concat(parts);
    if (buffer.byteLength > MAX_B2C_AUDIO_BYTES) {
      return NextResponse.json({ error: "Áudio muito grande." }, { status: 400 });
    }

    const examFiles =
      mode === "bundle"
        ? formData
            .getAll("files")
            .filter((entry): entry is File => entry instanceof File)
            .slice(0, MAX_B2C_EXAM_FILES)
        : [];
    if (examFiles.some((file) => file.size > MAX_B2C_EXAM_BYTES)) {
      return NextResponse.json(
        { error: `Cada anexo deve ter até ${Math.round(MAX_B2C_EXAM_BYTES / 1048576)} MB.` },
        { status: 400 },
      );
    }

    logger.info("Intake por chunks: processando", {
      feature: "b2c-intake-chunks",
      chunks: meta.totalChunks,
      bytes: buffer.byteLength,
      durationSec: meta.durationSec ?? null,
      examFiles: examFiles.length,
    });

    // Defesa em profundidade: a checagem do início é otimização (barra cedo);
    // esta é a que vale, porque o consentimento pode ter sido revogado enquanto
    // o upload acontecia.
    const stillMissing = await Promise.all(
      INTAKE_CONSENT_PURPOSES.map((purpose) => hasActiveConsent(auth.ctx.patientId, purpose)),
    );
    if (stillMissing.some((granted) => !granted)) {
      return NextResponse.json(
        { error: CONSENT_REQUIRED_ERROR, code: "CONSENT_REQUIRED" },
        { status: 403 },
      );
    }

    const images = (
      await Promise.all(
        examFiles.map(async (file) => ({
          mimeType: file.type || "application/octet-stream",
          base64: bufferToBase64(Buffer.from(await file.arrayBuffer())),
          fileName: file.name,
        })),
      )
    );

    const result = await processHealthIntake({
      healthProfileId: auth.ctx.healthProfileId,
      sourceType: "consultation_audio",
      audio: { mimeType: mime, base64: bufferToBase64(buffer) },
      audioDurationSec: meta.durationSec ?? null,
      expectedSpeakers: meta.speakers ?? 2,
      images,
    });
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 422 });
    }
    return NextResponse.json(result);
  } finally {
    await removeUpload(meta.uploadId);
  }
}

/** DELETE — o paciente desistiu; apaga os pedaços. */
export async function DELETE(request: Request) {
  const auth = await requireB2cPatientContext({ scope: "INTAKE" });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const url = new URL(request.url);
  const uploadId = url.searchParams.get("uploadId") ?? "";
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(uploadId)) {
    return NextResponse.json({ error: "uploadId inválido." }, { status: 400 });
  }
  if (!(await canUseUpload(uploadId, auth.ctx.authUserId))) {
    return NextResponse.json(
      { error: "Upload não pertence a esta conta." },
      { status: 403 },
    );
  }
  await removeUpload(uploadId);
  return NextResponse.json({ success: true });
}
