import { prisma } from "@/lib/prisma";

/**
 * Opt-out de envio proativo (Onda 2, PR 5).
 *
 * A Meta exige que a pessoa consiga sair dos envios iniciados pela
 * plataforma. A distinção que importa:
 *
 * - **Reativa**: a pessoa mandou mensagem e a gente responde. Sempre
 *   permitida — inclusive para explicar o próprio opt-out.
 * - **Proativa**: template de lembrete/atualização iniciado pela
 *   plataforma. Bloqueada com `optOutAt` preenchido.
 *
 * `parar` e `voltar` são comandos **reativos**: precisam de resposta mesmo
 * com opt-out ativo, senão a pessoa fica sem confirmação de que saiu.
 */

const OPT_OUT_PATTERN = /^(parar|stop|sair|descadastrar)$/i;
const OPT_IN_PATTERN = /^(voltar|reativar|retomar|start)$/i;

export type OptOutIntent = "opt_out" | "opt_in" | null;

export function detectOptOutIntent(text: string | null | undefined): OptOutIntent {
  if (!text) return null;
  const normalized = text.trim().replace(/[.!?]+$/, "").toLowerCase();
  if (!normalized) return null;
  if (OPT_OUT_PATTERN.test(normalized)) return "opt_out";
  if (OPT_IN_PATTERN.test(normalized)) return "opt_in";
  return null;
}

export async function setWhatsappOptOut(params: {
  phoneE164: string;
  optedOut: boolean;
}): Promise<boolean> {
  const result = await prisma.whatsAppIdentity.updateMany({
    where: { phoneE164: params.phoneE164 },
    data: { optOutAt: params.optedOut ? new Date() : null },
  });
  return result.count > 0;
}

export async function isWhatsappOptedOut(phoneE164: string): Promise<boolean> {
  const row = await prisma.whatsAppIdentity.findUnique({
    where: { phoneE164 },
    select: { optOutAt: true },
  });
  return Boolean(row?.optOutAt);
}

const OPT_OUT_REPLY = [
  "Pronto: não vou mais enviar lembretes nem avisos por aqui.",
  "",
  "Se quiser voltar a receber, é só mandar *voltar*.",
  "Você ainda pode me procurar quando precisar.",
].join("\n");

const OPT_IN_REPLY = [
  "Que bom ter você de volta! Lembretes e avisos estão reativados.",
].join("\n");

export function optOutReply(intent: "opt_out" | "opt_in"): string {
  return intent === "opt_out" ? OPT_OUT_REPLY : OPT_IN_REPLY;
}
