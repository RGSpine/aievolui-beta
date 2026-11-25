import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  verifyWhatsAppChallenge,
  verifyWhatsAppSignature,
} from "@/lib/channels/whatsapp/signature";
import {
  extractInboundMessages,
} from "@/lib/channels/whatsapp/payload";
import { processWhatsappWebhookMessages } from "@/lib/channels/whatsapp/inbound";
import { readWhatsAppChannelEnv } from "@/lib/channels/whatsapp/env";

/**
 * Webhook da Cloud API do WhatsApp.
 *
 * - `GET`: handshake `hub.challenge` exigindo `WHATSAPP_VERIFY_TOKEN`.
 * - `POST`: valida `X-Hub-Signature-256` sobre o corpo **cru** e responde 200
 *   rápido. A Meta reentrega se a resposta demorar; o ledger por `messageId`
 *   garante que isso não duplique comando.
 *
 * Rota pública de propósito: a Meta não tem sessão Supabase. A autenticação
 * acontece pela assinatura + identidade do telefone já vinculado.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const env = readWhatsAppChannelEnv();
  const params = request.nextUrl.searchParams;
  const ok = verifyWhatsAppChallenge({
    mode: params.get("hub.mode"),
    token: params.get("hub.verify_token"),
    verifyToken: env.WHATSAPP_VERIFY_TOKEN,
  });

  if (!ok) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  return new NextResponse(params.get("hub.challenge") ?? "", {
    status: 200,
    headers: { "Content-Type": "text/plain" },
  });
}

export async function POST(request: NextRequest) {
  const env = readWhatsAppChannelEnv();
  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");

  if (
    !verifyWhatsAppSignature({
      rawBody,
      signatureHeader: signature,
      appSecret: env.WHATSAPP_APP_SECRET,
    })
  ) {
    console.warn(
      JSON.stringify({ event: "whatsapp.webhook_invalid_signature" }),
    );
    return new NextResponse("Invalid signature", { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new NextResponse("Invalid JSON", { status: 400 });
  }

  const messages = extractInboundMessages(payload);
  if (messages.length === 0) {
    // Statuses, reações e eventos sem ação: 200 para a Meta parar de reenviar.
    return NextResponse.json({ ok: true, processed: 0 });
  }

  let outcomes: Awaited<ReturnType<typeof processWhatsappWebhookMessages>> = [];
  try {
    outcomes = await processWhatsappWebhookMessages(messages);
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "whatsapp.webhook_processing_failed",
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    // 200 proposital: o ledger já registrou a falha; reentrega não conserta
    // lógica de aplicação e geraria storm de retries.
  }

  return NextResponse.json({
    ok: true,
    processed: outcomes.filter((o) => o.status === "processed").length,
    duplicates: outcomes.filter((o) => o.status === "duplicate").length,
    unlinked: outcomes.filter((o) => o.status === "unlinked").length,
    failed: outcomes.filter((o) => o.status === "failed").length,
    undelivered: outcomes.filter((o) => o.deliveryError).length,
  });
}
