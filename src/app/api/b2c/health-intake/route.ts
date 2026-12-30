import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireB2cPatientContext } from "@/lib/b2c/patient-session";
import { processHealthIntake } from "@/lib/b2c/health-intake";
import {
  ALLOWED_B2C_AUDIO_MIME,
  ALLOWED_B2C_EXAM_MIME,
  B2C_HEALTH_INTAKE_RATE_LIMIT,
  MAX_B2C_AUDIO_BYTES,
  MAX_B2C_AUDIO_SECONDS,
  MAX_B2C_EXAM_BYTES,
  MAX_B2C_EXAM_FILES,
} from "@/lib/b2c/schemas";

export const runtime = "nodejs";
/** Consulta longa: janelas de transcrição + extração. Ver `transcribeLongConsultation`. */
export const maxDuration = 300;

function bufferToBase64(buffer: ArrayBuffer): string {
  return Buffer.from(buffer).toString("base64");
}

/** Duração informada pelo gravador (s). Fora da faixa → null (estimamos pelos bytes). */
function parseDurationSec(raw: FormDataEntryValue | null): number | null {
  const n = Number(String(raw ?? "").trim());
  if (!Number.isFinite(n) || n <= 0 || n > MAX_B2C_AUDIO_SECONDS + 60) return null;
  return Math.round(n);
}

/** 2 = profissional + paciente (padrão); 3 = com acompanhante. */
function parseSpeakerCount(raw: FormDataEntryValue | null): number {
  const n = Number(String(raw ?? "").trim());
  return n === 3 ? 3 : 2;
}

function collectExamFiles(formData: FormData): File[] {
  const files: File[] = [];
  const single = formData.get("file");
  if (single instanceof File && single.size > 0) files.push(single);
  for (const entry of formData.getAll("files")) {
    if (entry instanceof File && entry.size > 0) files.push(entry);
  }
  return files.slice(0, MAX_B2C_EXAM_FILES);
}

async function parseExamImages(files: File[]) {
  const images: Array<{ mimeType: string; base64: string; fileName?: string }> =
    [];
  for (const file of files) {
    if (file.size > MAX_B2C_EXAM_BYTES) {
      return {
        error: `Arquivo muito grande: ${file.name} (máx. 8 MB).`,
      } as const;
    }
    const mime = (file.type || "").split(";")[0]!.trim().toLowerCase();
    if (!ALLOWED_B2C_EXAM_MIME.has(mime)) {
      return {
        error: "Use PDF ou imagem (JPEG, PNG, WebP, GIF).",
      } as const;
    }
    images.push({
      mimeType: mime,
      base64: bufferToBase64(await file.arrayBuffer()),
      fileName: file.name,
    });
  }
  return { images } as const;
}

/**
 * Captação B2C: áudio (até `MAX_B2C_AUDIO_SECONDS/60` min) e/ou até 3 exames
 * → memória do Mapa. mode=audio | exam | bundle (áudio + arquivos no mesmo envio).
 */
export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Formulário inválido." }, { status: 400 });
  }

  const requestedProfileId =
    String(formData.get("healthProfileId") ?? "").trim() || null;

  const auth = await requireB2cPatientContext({
    healthProfileId: requestedProfileId,
    scope: "INTAKE",
  });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const rl = await enforceRateLimit(
    `b2c-health-intake:${auth.ctx.authUserId}`,
    B2C_HEALTH_INTAKE_RATE_LIMIT,
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Tente em ${rl.resetIn}s.` },
      { status: 429 },
    );
  }

  const modeRaw = String(formData.get("mode") ?? "").trim();
  const mode =
    modeRaw === "exam" || modeRaw === "audio" || modeRaw === "bundle"
      ? modeRaw
      : null;
  if (!mode) {
    return NextResponse.json(
      { error: "Informe mode=audio, exam ou bundle." },
      { status: 400 },
    );
  }

  const examFiles = collectExamFiles(formData);
  if (examFiles.length > MAX_B2C_EXAM_FILES) {
    return NextResponse.json(
      { error: `Envie no máximo ${MAX_B2C_EXAM_FILES} arquivos por vez.` },
      { status: 400 },
    );
  }

  if (mode === "audio" || mode === "bundle") {
    const file = formData.get("audio");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Envie o áudio." }, { status: 400 });
    }
    if (file.size > MAX_B2C_AUDIO_BYTES) {
      return NextResponse.json({ error: "Áudio muito grande." }, { status: 400 });
    }
    const mime = (file.type || "audio/webm").split(";")[0]!.trim().toLowerCase();
    if (!mime.startsWith("audio/") && !ALLOWED_B2C_AUDIO_MIME.has(mime)) {
      return NextResponse.json(
        { error: "Formato de áudio não suportado." },
        { status: 400 },
      );
    }
    const durationSec = parseDurationSec(formData.get("durationSec"));
    const expectedSpeakers = parseSpeakerCount(formData.get("speakers"));

    let images:
      | Array<{ mimeType: string; base64: string; fileName?: string }>
      | undefined;
    if (mode === "bundle" || examFiles.length > 0) {
      const parsed = await parseExamImages(examFiles);
      if ("error" in parsed) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      images = parsed.images;
    }

    const result = await processHealthIntake({
      healthProfileId: auth.ctx.healthProfileId,
      sourceType:
        images && images.length > 0 ? "consultation_bundle" : "consultation_audio",
      audio: {
        mimeType: mime || "audio/webm",
        base64: bufferToBase64(await file.arrayBuffer()),
      },
      audioDurationSec: durationSec,
      expectedSpeakers,
      images,
    });
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 422 });
    }
    return NextResponse.json(result);
  }

  if (examFiles.length === 0) {
    return NextResponse.json(
      { error: "Envie o exame (imagem ou PDF)." },
      { status: 400 },
    );
  }

  const parsed = await parseExamImages(examFiles);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const result = await processHealthIntake({
    healthProfileId: auth.ctx.healthProfileId,
    sourceType: "exam_ocr",
    images: parsed.images,
  });
  if (!result.success) {
    return NextResponse.json({ error: result.error }, { status: 422 });
  }
  return NextResponse.json(result);
}
