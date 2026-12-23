"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sanitizeText } from "@/lib/sanitize";
import { requireB2cPatientContext } from "@/lib/b2c/patient-session";
import { logHealthAudit } from "@/lib/b2c/health-audit";
import {
  getConsentState,
  grantConsent,
  revokeConsent,
} from "@/lib/b2c/consent";
import {
  CONSENT_PURPOSES,
  CONSENT_TEXTS,
  CONSENT_DOCUMENT_VERSION,
  canRevokePurpose,
  consentTextFor,
  isConsentPurpose,
  type ConsentPurpose,
  type ConsentState,
} from "@/lib/b2c/consent-rules";

const CONSENT_PURPOSE_VALUES = CONSENT_PURPOSES as unknown as [string, ...string[]];

const grantSchema = z.object({
  purpose: z.enum(CONSENT_PURPOSE_VALUES),
  /** Checkbox marcado pelo próprio titular — obrigatório por lei (art. 8º). */
  accepted: z.literal(true),
  /**
   * Versão do texto que o usuário VIU na tela. Se não bater com a vigente, o
   * cliente está desatualizado e precisa recarregar — consentir sobre texto
   * diferente do que foi exibido não é consentimento informado.
   */
  documentVersion: z.string().min(1).max(32),
  guardianNote: z.string().max(200).optional(),
});

const revokeSchema = z.object({
  purpose: z.enum(CONSENT_PURPOSE_VALUES),
});

export type ConsentActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

/** Leitura para a UI renderizar os checkboxes com o estado real. */
export async function getMyConsentState(): Promise<
  ConsentActionResult<ConsentState & { documentVersion: string; texts: typeof CONSENT_TEXTS }>
> {
  const auth = await requireB2cPatientContext();
  if (!auth.ok) return { success: false, error: auth.error };

  const state = await getConsentState(auth.ctx.patientId);
  return {
    success: true,
    data: { ...state, documentVersion: CONSENT_DOCUMENT_VERSION, texts: CONSENT_TEXTS },
  };
}

/**
 * Registra o consentimento de UMA finalidade, antes de qualquer gravação de
 * dado sensível daquela finalidade.
 */
export async function grantMyConsent(
  raw: unknown,
): Promise<ConsentActionResult<{ purpose: ConsentPurpose }>> {
  const auth = await requireB2cPatientContext();
  if (!auth.ok) return { success: false, error: auth.error };

  const parsed = grantSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: "Pedido de consentimento inválido." };
  }

  const { purpose, documentVersion, guardianNote } = parsed.data;
  if (!isConsentPurpose(purpose)) {
    return { success: false, error: "Finalidade de consentimento desconhecida." };
  }

  // Texto mudou desde que a tela carregou: não registra consentimento "cego".
  if (documentVersion !== CONSENT_DOCUMENT_VERSION) {
    return {
      success: false,
      error:
        "O texto de consentimento foi atualizado. Recarregue a página para ler a versão atual antes de aceitar.",
    };
  }

  const text = consentTextFor(purpose);
  if (!text) {
    return { success: false, error: "Finalidade de consentimento desconhecida." };
  }

  // Menor de idade: o art. 14 exige consentimento do responsável. Registramos a
  // identificação quando informada; a política de menor consta no texto do bloco.
  const note = guardianNote ? sanitizeText(guardianNote).slice(0, 200) : null;

  const result = await grantConsent({
    patientId: auth.ctx.patientId,
    purpose,
    healthProfileId: auth.ctx.healthProfileId,
    guardianNote: note,
  });
  if (!result.ok) return { success: false, error: result.error };

  await logHealthAudit({
    patientId: auth.ctx.patientId,
    healthProfileId: auth.ctx.healthProfileId,
    action: "CONSENT_GRANT",
    success: true,
    metadata: { purpose, documentVersion },
  });

  revalidatePath("/mapa-saude");
  revalidatePath("/dashboard");
  return { success: true, data: { purpose } };
}

/**
 * Revoga uma finalidade. Para o tratamento **futuro** — os registros clínicos
 * já guardados permanecem (guarda de prontuário, art. 16, I).
 */
export async function revokeMyConsent(
  raw: unknown,
): Promise<ConsentActionResult<{ purpose: ConsentPurpose; revoked: number }>> {
  const auth = await requireB2cPatientContext();
  if (!auth.ok) return { success: false, error: auth.error };

  const parsed = revokeSchema.safeParse(raw);
  if (!parsed.success) {
    return { success: false, error: "Pedido de revogação inválido." };
  }
  if (!parsed.success || !isConsentPurpose(parsed.data.purpose)) {
    return { success: false, error: "Finalidade de consentimento desconhecida." };
  }

  // A guarda do histórico é a base do próprio serviço: revogá-la significaria
  // não poder manter os dados de saúde. Bloqueamos e orientamos a exclusão da
  // conta, que é o caminho correto (art. 18, VI).
  if (!canRevokePurpose(parsed.data.purpose)) {
    return {
      success: false,
      error:
        "Este consentimento é a base para guardar seu histórico de saúde. Para removê-lo, exclua os dados ou a conta em Privacidade.",
    };
  }

  const result = await revokeConsent(auth.ctx.patientId, parsed.data.purpose);
  await logHealthAudit({
    patientId: auth.ctx.patientId,
    healthProfileId: auth.ctx.healthProfileId,
    action: "CONSENT_REVOKE",
    success: true,
    metadata: { purpose: parsed.data.purpose, revoked: result.revoked },
  });
  revalidatePath("/mapa-saude");
  return { success: true, data: { purpose: parsed.data.purpose, revoked: result.revoked } };
}
