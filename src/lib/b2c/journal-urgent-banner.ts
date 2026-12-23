/**
 * Aviso de urgência ao paciente depois de um relato.
 *
 * O Red Flag Detector roda no servidor e devolve `triage` na resposta do
 * `POST /api/b2c/health-journal`. Este módulo só decide COMO dizer aquilo ao
 * paciente — nenhuma regra clínica mora aqui.
 *
 * PRINCÍPIO: o texto vem das flags, não de improviso da UI. `escalateToEmergency`
 * manda procurar urgência mesmo que a severidade pareça "só" HIGH; se a flag não
 * veio, nenhuma tela inventa um diagnóstico. O banner nunca dá diagnóstico nem
 * prescreve — ele encaminha.
 */

export type JournalUrgentBannerTriage = {
  severity: "MEDIUM" | "HIGH" | "CRITICAL";
  escalateToEmergency: boolean;
  offerPrioritySlot: boolean;
  blockExerciseAdvice: boolean;
};

export type JournalUrgentBanner = {
  severity: JournalUrgentBannerTriage["severity"];
  /** Título curto — leitura em uma olhada. */
  title: string;
  /** Corpo: o que fazer agora, em ordem de prioridade. */
  body: string;
  /** Rótulo do botão principal. */
  actionLabel: string;
  /** Destino do botão principal. */
  actionHref: string;
  /** Tom visual — `emergency` é reservado para escalonamento de urgência. */
  tone: "emergency" | "attention";
};

const SEVERITY_TITLE: Record<JournalUrgentBannerTriage["severity"], string> = {
  CRITICAL: "Procure atendimento agora",
  HIGH: "Fale com um profissional sobre este relato",
  MEDIUM: "Vale conversar com seu profissional",
};

/**
 * `null` = nada a interromper. O paciente segue usando o mapa normalmente.
 */
export function buildJournalUrgentBanner(
  triage: JournalUrgentBannerTriage | null | undefined,
): JournalUrgentBanner | null {
  if (!triage) return null;

  // CRITICAL e escalonamento de urgência têm o mesmo destino: o paciente não
  // deve tentar "esperar passar".
  const emergency =
    triage.severity === "CRITICAL" || triage.escalateToEmergency;

  if (emergency) {
    return {
      severity: triage.severity,
      title: SEVERITY_TITLE[triage.severity],
      body: [
        "O que você relatou pode precisar de avaliação imediata.",
        "Ligue 192 (SAMU) ou vá ao pronto atendimento mais próximo. Se estiver com alguém, peça para acompanhar você.",
        triage.blockExerciseAdvice
          ? "Não faça esforço físico até ser avaliado."
          : "Se piorar, não espere: procure atendimento.",
      ].join(" "),
      actionLabel: "Ver orientações de urgência",
      actionHref: "/mapa-saude/estado",
      tone: "emergency",
    };
  }

  return {
    severity: triage.severity,
    title: SEVERITY_TITLE[triage.severity],
    body: [
      "Seu relato tem um ponto que merece atenção profissional.",
      triage.offerPrioritySlot
        ? "Você pode antecipar seu retorno na agenda."
        : "Se estiver com um profissional vinculado, envie o relato pelo próprio mapa.",
      triage.blockExerciseAdvice
        ? "Evite esforço físico até falar com ele."
        : "Se piorar, procure atendimento.",
    ].join(" "),
    actionLabel: triage.offerPrioritySlot ? "Antecipar meu retorno" : "Conversar com a Esther",
    actionHref: triage.offerPrioritySlot ? "/mapa-saude/agenda" : "/mapa-saude/perguntas",
    tone: "attention",
  };
}
