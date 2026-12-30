/**
 * Janela de atendimento de 24h da Cloud API.
 *
 * A Meta só aceita texto livre (inclusive botões) até 24h depois da última
 * mensagem do usuário. Fora da janela: somente template aprovado.
 *
 * Guardamos o instante da última mensagem **recebida** por telefone em Redis
 * (TTL de 25h, um pouco maior que a janela, para responder com precisão sobre
 * o "fechado"). Sem Redis, degradamos para "aberta": o envio falha de forma
 * visível e auditável no log em vez de silenciosamente nunca enviar.
 */

const WINDOW_MS = 24 * 60 * 60 * 1000;
const STORE_TTL_SECONDS = 25 * 60 * 60;

function key(phoneE164: string): string {
  return `wa:window:${phoneE164}`;
}

async function redisClient() {
  const { getRedis } = await import("@/lib/redis");
  return getRedis();
}

export async function touchCustomerWindow(phoneE164: string): Promise<void> {
  try {
    const redis = await redisClient();
    if (!redis) return;
    await redis.set(key(phoneE164), String(Date.now()), {
      ex: STORE_TTL_SECONDS,
    });
  } catch {
    // Janela é otimização de entrega; falha aqui não pode derrubar o webhook.
  }
}

export type CustomerWindowStatus =
  | { open: true; closesAt: string }
  | { open: false; reason: string };

export async function getCustomerWindowStatus(
  phoneE164: string,
  now: number = Date.now(),
): Promise<CustomerWindowStatus> {
  try {
    const redis = await redisClient();
    if (!redis) return { open: true, closesAt: new Date(now + WINDOW_MS).toISOString() };
    const raw = await redis.get<string>(key(phoneE164));
    const last = raw ? Number(raw) : NaN;
    if (!Number.isFinite(last)) {
      return { open: false, reason: "Sem mensagem recente do usuário." };
    }
    const closesAt = last + WINDOW_MS;
    if (closesAt <= now) {
      return { open: false, reason: "Janela de 24h fechada." };
    }
    return { open: true, closesAt: new Date(closesAt).toISOString() };
  } catch {
    return { open: true, closesAt: new Date(now + WINDOW_MS).toISOString() };
  }
}

export { WINDOW_MS as WHATSAPP_CUSTOMER_WINDOW_MS };
