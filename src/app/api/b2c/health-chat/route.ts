import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireB2cPatientContext } from "@/lib/b2c/patient-session";
import { runPatientHealthChat } from "@/lib/b2c/health-chat";
import {
  B2C_HEALTH_CHAT_RATE_LIMIT,
  healthChatMessageSchema,
} from "@/lib/b2c/schemas";
import { firstZodError } from "@/lib/marketplace/schemas";

export const runtime = "nodejs";
export const maxDuration = 90;

/**
 * Assistente de saúde B2C (1:1) — texto sobre o Mapa de Saúde do paciente.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = healthChatMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: firstZodError(parsed.error) },
      { status: 400 },
    );
  }

  // O chat atualiza o panorama clínico do perfil (`persistPanorama`) — um
  // VIEWER não deve alterar estado clínico pelo chat.
  const auth = await requireB2cPatientContext({
    healthProfileId: parsed.data.healthProfileId,
    scope: "INTAKE",
  });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const rl = await enforceRateLimit(
    `b2c-health-chat:${auth.ctx.authUserId}`,
    B2C_HEALTH_CHAT_RATE_LIMIT,
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Tente em ${rl.resetIn}s.` },
      { status: 429 },
    );
  }

  const result = await runPatientHealthChat({
    healthProfileId: auth.ctx.healthProfileId,
    userText: parsed.data.text,
  });
  if (!result.success) {
    return NextResponse.json({ error: result.error }, { status: 422 });
  }
  return NextResponse.json(result);
}
