/**
 * Evidência sintética de evolução clínica em PT-BR (~75 s de fala) para o
 * smoke e2e de áudio (`scripts/smoke/evolution-audio.e2e.mts`).
 *
 * Trechos longos com o MESMO conteúdo repetido 3× aumentam o peso do áudio
 * sem inventar outro conteúdo clínico.
 */
export const SHORT_AUDIO_CASE = {
  patientName: "Maria Helena dos Santos",
  patientFacts: [
    "mulher de 54 anos",
    "trabalha como auxiliar de enfermagem",
    "sentindo dor no lado direito do quadril há 3 dias",
    "sem febre",
    "relaxante muscular prescrito ontem",
    "retorno em 14 dias",
    "emagrecimento há 10 meses",
  ],
  narrative: [
    "Paciente Maria Helena dos Santos, cinquenta e quatro anos, auxiliar de enfermagem, refere dor no lado direito do quadril.",
    "Cinquenta e quatro anos, auxiliar de enfermagem, dor no lado direito do quadril há três dias.",
    "Dor no lado direito do quadril há três dias, nega febre, nega trauma.",
    "A dor piora ao levantar da cama e ao caminhar longas distâncias, melhora com repouso e calor local.",
    "Nega febre, nega trauma, nega perda de peso involuntária.",
    "Relata também emagrecimento de doze quilos nos últimos dez meses, de forma intencional, com dieta orientada.",
    "Ao exame, bom estado geral, corada, hidratada, marcha claudicante à direita.",
    "Palpação da articulação coxofemoral direita com dor na região trocantérica, sem edema.",
    "Força muscular preservada, sensibilidade preservada, reflexos normais.",
    "Teste de FABER positivo à direita, teste de Trendelenburg negativo.",
    "Conduta: receito relaxante muscular conforme prescrição de ontem, orientado alongamento de glúteo e flexores de quadril.",
    "Cinquenta e quatro anos, auxiliar de enfermagem, dor no lado direito do quadril há três dias, nega febre e nega trauma.",
    "Orientado alongamento de glúteo e flexores de quadril, calor local e retorno em quatorze dias.",
    "Retorno em quatorze dias, reavaliando quadris e quadril e mobilidade.",
    "Dor no lado direito do quadril há três dias, nega febre, nega trauma, sem edema.",
    "Auxiliar de enfermagem, emagrecimento intencional de doze quilos em dez meses, sem febre.",
    "Retorno em quatorze dias com reavaliação do quadril direito, o quadril.",
  ],
  expansions: [
    "A paciente refere também melhora parcial após o relaxante muscular prescrito ontem.",
    "A paciente refere também sono preservado e apetite normal.",
    "A paciente refere também dificuldade ao colocar meia do lado direito.",
    "A paciente refere também nega claudicação intermitente e nega déficit motor.",
    "A paciente refere também nega parestesia e nega sensação de fraqueza.",
    "A paciente refere também bom estado geral.",
    "A paciente refere também bom estado geral.",
    "A paciente refere também bom estado geral.",
    "A paciente refere também bom estado geral.",
    "A paciente refere também bom estado geral.",
  ],
  repeat: 3,
} as const;

export type ShortAudioCase = typeof SHORT_AUDIO_CASE;
