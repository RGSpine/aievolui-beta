/**
 * ALERTA AO PROFISSIONAL — a perna que faltava do Red Flag Detector.
 *
 * O detector decide que um relato é HIGH/CRITICAL. Este módulo decide QUEM fica
 * sabendo e se o envio é permitido. Sem ele, a trava protege a resposta do chat
 * mas ninguém fica sabendo que o paciente piorou.
 *
 * PRINCÍPIOS
 *
 * 1. **O alerta não é o relato.** Vai só o essencial clínico (severidade, sinal,
 *    data), não a transcrição. Quem precisa do texto abre a ficha e vê o relato
 *    original — com permissão de leitura normal. Menos dado em trânsito, menos
 *    superfície de LGPD.
 *
 * 2. **Só para quem já tem o perfil.** Profissional com vínculo ACTIVE
 *    (`ProfessionalPatientLink`). Alerta não cria vínculo nem amplia acesso.
 *
 * 3. **Menor de idade: não sai do perfil sem consentimento.** Mesma regra do
 *    compartilhamento manual (`checkSharingConsent`, LGPD art. 14). A recusa é
 *    registrada no retorno para que a UI oriente o responsável.
 *
 * 4. **Idempotente.** Usa a chave única (`professionalProfileId, kind, sourceId`)
 *    de `SharedHealthUpdate`: dois workers, ou um retry, não geram dois alertas
 *    para o mesmo relato.
 */
import { prisma } from "@/lib/prisma";
import { sanitizeText } from "@/lib/sanitize";
import { logger } from "@/lib/logger";
import { checkSharingConsent } from "@/lib/b2c/minor-consent";
import { shareHealthUpdateWithLinks } from "@/lib/b2c/professional-link";
import { sendPushIfNotDelivered } from "@/lib/web-push/send";
import type { JournalTriage } from "@/lib/clinical-chat/assess-journal-entry";

export type AlertDispatchResult = {
  /** Profissionais ativos encontrados para o perfil. */
  linkedProfessionals: number;
  /** Alertas efetivamente criados (novos, não duplicados). */
  sent: number;
  /** Pushers entregues no celular/navegador do profissional. */
  pushed: number;
  /** Bloqueado por consentimento de menor — nada foi enviado. */
  blockedByConsent: boolean;
  reason: string;
};

function alertTitle(severity: JournalTriage["severity"]): string {
  return severity === "CRITICAL"
    ? "ALERTA: relato com sinal de alarme crítico"
    : "Atenção: relato com piora/divergência clínica";
}

/**
 * Corpo do alerta. Curto de propósito — o profissional precisa decidir em segundos
 * se abre a ficha, não ler um relatório.
 */
export function buildAlertBody(params: {
  triage: JournalTriage;
  patientName: string;
  reportDate: Date;
}): string {
  const { triage } = params;
  const lines = [
    `Paciente: ${sanitizeText(params.patientName).slice(0, 120)}`,
    `Data do relato: ${params.reportDate.toLocaleString("pt-BR")}`,
    `Severidade: ${triage.severity}`,
  ];
  if (triage.summary) lines.push(`Sinal detectado: ${triage.summary}`);
  if (triage.baselineDate) {
    lines.push(`Comparado com registro do profissional de: ${triage.baselineDate}`);
  }
  if (triage.escalateToEmergency) {
    lines.push("Orientação dada ao paciente: procurar atendimento de urgência.");
  }
  if (triage.offerPrioritySlot) {
    lines.push("Sugestão: oferecer retorno antecipado.");
  }
  lines.push(
    "Este alerta é automático e não substitui a leitura do relato na ficha.",
  );
  return lines.join("\n").slice(0, 2_000);
}

/**
 * Deep-link do push: abre a ficha do profissional já no relato que disparou o
 * alerta. Se o profissional tocar, ele cai no dado — não num menu de ficha.
 */
export function alertPushUrl(chartPatientId: string, entryId: string): string {
  return `/dashboard/patients/${chartPatientId}?tab=mapa&journal=${encodeURIComponent(entryId)}`;
}

/**
 * Envia o alerta de uma triagem persistida.
 *
 * `guardianConsentGiven`: o responsável marcou consentimento NESTA sessão para
 * este envio. Sem ele, perfil de menor não recebe alerta — o retorno diz por quê.
 */
export async function dispatchJournalAlert(params: {
  healthProfileId: string;
  entryId: string;
  triage: JournalTriage;
  reportedAt: Date;
  guardianConsentGiven?: boolean;
}): Promise<AlertDispatchResult> {
  const empty = (reason: string): AlertDispatchResult => ({
    linkedProfessionals: 0,
    sent: 0,
    pushed: 0,
    blockedByConsent: false,
    reason,
  });

  if (params.triage.severity !== "CRITICAL" && params.triage.severity !== "HIGH") {
    return empty("severidade abaixo do limiar de alerta");
  }

  const profile = await prisma.healthProfile.findUnique({
    where: { id: params.healthProfileId },
    select: {
      name: true,
      dateOfBirth: true,
      relationship: true,
      patient: { select: { id: true } },
    },
  });
  if (!profile) return empty("perfil não encontrado");

  const consent = checkSharingConsent({
    dateOfBirth: profile.dateOfBirth,
    relationship: profile.relationship,
    // Quem aciona este envio é quem está autenticado na sessão do perfil (o
    // `requireB2cPatientContext` já validou o acesso ao perfil antes da rota
    // chamar aqui). O gate que importa é o de MENOR: sem consentimento do
    // responsável nesta sessão, nada sai — mesmo de um perfil que ele acessa.
    isOwnerOrGuardian: true,
    consentGiven: params.guardianConsentGiven === true,
  });
  if (!consent.ok) {
    logger.info("Alerta de relato bloqueado por consentimento", {
      feature: "journal-alert",
      error: consent.error,
    });
    return {
      linkedProfessionals: 0,
      sent: 0,
      pushed: 0,
      blockedByConsent: true,
      reason: consent.error,
    };
  }

  const links = await prisma.professionalPatientLink.findMany({
    where: { healthProfileId: params.healthProfileId, status: "ACTIVE" },
    select: { professionalProfileId: true },
    take: 8,
  });
  if (links.length === 0) return empty("nenhum profissional vinculado");

  try {
    const { sent, recipients } = await shareHealthUpdateWithLinks({
      healthProfileId: params.healthProfileId,
      patientName: profile.name,
      email: null,
      phone: null,
      dateOfBirth: profile.dateOfBirth,
      professionalProfileIds: links.map((link) => link.professionalProfileId),
      kind: "JOURNAL",
      sourceId: params.entryId,
      title: alertTitle(params.triage.severity),
      body: buildAlertBody({
        triage: params.triage,
        patientName: profile.name,
        reportDate: params.reportedAt,
      }),
      // Marca como ALERTA na fila do profissional. Sem isto o item entra como
      // "informação do mapa" comum e a piora se perde no meio de vacinas e laudos.
      triageSeverity: params.triage.severity,
    });

    // Push por profissional — força o alerta a sair da caixa e aparecer no
    // celular. Só para quem REALMENTE recebeu agora (`recipients` exclui os que
    // já tinham a atualização), e nunca bloqueante: se o push falhar, o alerta
    // continua na fila do dashboard.
    const pushResults = await Promise.all(
      recipients.map((recipient) =>
        sendPushIfNotDelivered({
          userId: recipient.professionalUserId,
          // Chave por relato + profissional: deduplica retries, mas um novo
          // relato do mesmo paciente gera novo push.
          dedupeKey: `clinical-alert:${params.entryId}:${recipient.professionalProfileId}`,
          kind: "clinical_alert",
          payload: {
            title: alertTitle(params.triage.severity),
            body: buildAlertBody({
              triage: params.triage,
              patientName: profile.name,
              reportDate: params.reportedAt,
            }),
            url: alertPushUrl(recipient.chartPatientId, params.entryId),
            tag: `clinical-alert-${params.entryId}`,
          },
        }).catch((error: unknown) => {
          logger.warn("Falha ao enviar push de alerta clínico", {
            feature: "journal-alert",
            userId: recipient.professionalUserId,
            error: error instanceof Error ? error.message : String(error),
          });
          return false;
        }),
      ),
    );
    const pushed = pushResults.filter(Boolean).length;

    logger.info("Alerta de relato despachado", {
      feature: "journal-alert",
      severity: params.triage.severity,
      linked: links.length,
      sent,
      pushed,
    });
    return {
      linkedProfessionals: links.length,
      sent,
      pushed,
      blockedByConsent: false,
      reason: sent > 0 ? "enviado" : "já alertado para este relato",
    };
  } catch (error) {
    // Falha de alerta nunca desfaz a triagem nem o relato: o profissional ainda
    // vê o relato na ficha, e a triagem está persistida para nova tentativa.
    logger.error("Falha ao despachar alerta de relato", {
      feature: "journal-alert",
      error: error instanceof Error ? error.message : String(error),
    });
    return {
      linkedProfessionals: 0,
      sent: 0,
      pushed: 0,
      blockedByConsent: false,
      reason: "falha no envio — triagem preservada para nova tentativa",
    };
  }
}
