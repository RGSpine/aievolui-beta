import { NextResponse } from "next/server";
import { z } from "zod";
import {
  confirmPendingAction,
  discardPendingAction,
} from "@/lib/commands/pending-action";
import { applyConfirmedPending } from "@/lib/commands/pending-action-buttons";
import { prisma } from "@/lib/prisma";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { requireB2cPatientContext } from "@/lib/b2c/patient-session";
import { enforceRateLimit, AI_GENERATION_RATE_LIMIT } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

/**
 * Confirmação de rascunho pela UI (Onda 2, PR 3).
 *
 * Mesmo caminho do botão do WhatsApp: o app confirma no painel de rascunhos
 * e este endpoint resolve o `PendingAction`.
 *
 * O cliente envia **só o nonce**. O payload está congelado no banco desde a
 * criação do rascunho, então um cliente comprometido não consegue trocar o
 * conteúdo de uma operação financeira ou clínica já revisada.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  nonce: z.string().min(8).max(120),
  action: z.enum(["confirm", "discard"]),
  subjectKind: z.enum(["professional", "patient"]),
});

type AuthContext = {
  email: string | null;
  professionalUserId: string | null;
  patientId: string | null;
};

async function resolveAuthContext(): Promise<AuthContext | null> {
  // Paciente (B2C): contexto já resolve perfil + escopo.
  const b2c = await requireB2cPatientContext().catch(() => null);
  if (b2c?.ok) {
    return {
      email: b2c.ctx.email,
      patientId: b2c.ctx.patientId,
      professionalUserId: null,
    };
  }

  // Profissional (B2B): mesma regra das server actions de agenda/billing.
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) return null;

  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [{ authUserId: user.id }, { email: user.email ?? "" }],
    },
    select: { id: true },
  });
  if (!dbUser) return null;
  return { email: user.email ?? null, patientId: null, professionalUserId: dbUser.id };
}

export async function POST(request: Request) {
  const auth = await resolveAuthContext();
  if (!auth) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados inválidos.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const subjectKey =
    parsed.data.subjectKind === "professional"
      ? auth.professionalUserId
      : auth.patientId;
  if (!subjectKey) {
    return NextResponse.json(
      { error: "Este tipo de rascunho não pertence à sua conta." },
      { status: 403 },
    );
  }

  const rlKey = `commands:confirm:${auth.email ?? subjectKey}`;
  const rl = await enforceRateLimit(rlKey, AI_GENERATION_RATE_LIMIT);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Tente em ${rl.resetIn}s.` },
      { status: 429 },
    );
  }

  if (parsed.data.action === "discard") {
    const out = await discardPendingAction({
      nonce: parsed.data.nonce,
      subjectKey,
    });
    if (!out.ok) {
      return NextResponse.json({ error: out.error }, { status: out.status });
    }
    logger.info("Rascunho descartado", {
      feature: "commands",
      nonce: parsed.data.nonce,
    });
    return NextResponse.json({ ok: true, action: "discard" });
  }

  const confirmed = await confirmPendingAction({
    nonce: parsed.data.nonce,
    subjectKey,
  });
  if (!confirmed.ok) {
    return NextResponse.json({ error: confirmed.error }, { status: confirmed.status });
  }

  const applied = await applyConfirmedPending({ confirmed: confirmed.action });
  if (!applied.ok) {
    return NextResponse.json({ error: applied.error }, { status: applied.status });
  }

  logger.info("Rascunho confirmado", {
    feature: "commands",
    nonce: parsed.data.nonce,
    intent: confirmed.action.intent,
    resultKind: applied.result.kind,
  });

  return NextResponse.json({ ok: true, action: "confirm", result: applied.result });
}
