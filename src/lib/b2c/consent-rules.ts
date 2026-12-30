/**
 * Regras de consentimento B2C — parte PURA, sem banco e sem `server-only`.
 *
 * Separado de `consent.ts` (que fala com Prisma) para que as invariantes
 * jurídicas sejam testáveis: se alguém mudar a regra de bloqueio, o teste
 * quebra antes de chegar em produção.
 */

export const CONSENT_PURPOSES = [
  /** Guardar o prontuário/histórico de saúde no Mapa de Saúde. */
  "HEALTH_RECORD",
  /** Processar o conteúdo com IA (transcrição, resumo, evolução). */
  "AI_PROCESSING",
  /** Compartilhar com o profissional que o paciente escolher. */
  "SHARE_PROFESSIONAL",
] as const;

export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

const CONSENT_PURPOSE_SET: ReadonlySet<string> = new Set(CONSENT_PURPOSES);

export function isConsentPurpose(value: string): value is ConsentPurpose {
  return CONSENT_PURPOSE_SET.has(value);
}

export type ConsentText = {
  purpose: ConsentPurpose;
  title: string;
  body: string;
  consequence: string;
  required: boolean;
};

export const CONSENT_TEXTS: readonly ConsentText[] = [
  {
    purpose: "HEALTH_RECORD",
    title: "Guardar meu histórico de saúde",
    body:
      "Autorizo a AI.Evolui a tratar os meus dados pessoais de saúde — incluindo dados sensíveis (art. 5º, II, da LGPD) como sintomas, medicamentos, exames e relatos — para manter o meu histórico clínico e o meu Mapa de Saúde.",
    consequence: "Sem este consentimento não é possível guardar dados de saúde na sua conta.",
    required: true,
  },
  {
    purpose: "AI_PROCESSING",
    title: "Processar meu conteúdo com inteligência artificial",
    body:
      "Autorizo o processamento do meu conteúdo de saúde por ferramentas de IA (Google Gemini e DeepSeek) para transcrever, resumir e organizar informações. Envio apenas o trecho necessário para cada tarefa e esses provedores não usam os meus dados para treinar modelos.",
    consequence:
      "Sem este consentimento você continua podendo registrar dados manualmente, mas sem transcrição automática, resumos ou evoluções geradas por IA.",
    required: false,
  },
  {
    purpose: "SHARE_PROFESSIONAL",
    title: "Compartilhar com o profissional que eu escolher",
    body:
      "Autorizo o compartilhamento do meu histórico de saúde com o profissional de saúde que eu escolher, para fins de acompanhamento clínico. Posso revogar este acesso a qualquer momento.",
    consequence: "Sem este consentimento o profissional não consegue ver o seu histórico pelo app.",
    required: false,
  },
] as const;

/** Apenas as finalidades obrigatórias — base do bloqueio de entrada de dado. */
export const REQUIRED_CONSENT_PURPOSES: readonly ConsentPurpose[] = CONSENT_TEXTS.filter(
  (t) => t.required,
).map((t) => t.purpose);

/**
 * Finalidades exigidas para RECEBER conteúdo sensível no fluxo de intake
 * (áudio de consulta / documentos).
 *
 * `HEALTH_RECORD`: sem isso não há onde guardar.
 * `AI_PROCESSING`: o intake existe para ser transcrito por IA — receber o áudio
 * sem esta autorização seria tratar dado sensível sem base legal para a finalidade.
 *
 * `SHARE_PROFESSIONAL` fica de fora: não é necessária para o upload.
 */
export const INTAKE_CONSENT_PURPOSES: readonly ConsentPurpose[] = [
  "HEALTH_RECORD",
  "AI_PROCESSING",
];

/**
 * Finalidades exigidas para gravar conteúdo de saúde digitado/escolhido pelo
 * próprio paciente (diário manual, check-in diário, tarefas).
 *
 * Só `HEALTH_RECORD`: não há IA envolvida. Exigir `AI_PROCESSING` aqui seria
 * bloquear o paciente que recusou a IA de usar o app no modo manual — o que
 * contradiz o que o próprio texto do consentimento promete.
 */
export const MANUAL_RECORD_CONSENT_PURPOSES: readonly ConsentPurpose[] = ["HEALTH_RECORD"];

/**
 * Finalidades exigidas para conteúdo que será transcrito/analisado por IA
 * (áudio de diário, áudio de consulta, documentos enviados para leitura).
 */
export const AI_RECORD_CONSENT_PURPOSES: readonly ConsentPurpose[] = [
  "HEALTH_RECORD",
  "AI_PROCESSING",
];

export function consentTextFor(purpose: ConsentPurpose): ConsentText | null {
  return CONSENT_TEXTS.find((text) => text.purpose === purpose) ?? null;
}

export type ConsentStatus = {
  purpose: ConsentPurpose;
  granted: boolean;
  grantedAt: Date | null;
};

export type ConsentState = {
  /** `true` quando todas as finalidades obrigatórias estão consentidas na versão vigente. */
  complete: boolean;
  missingRequired: ConsentPurpose[];
  statuses: ConsentStatus[];
};

/**
 * A partir das linhas do banco (na versão vigente), monta o estado por finalidade.
 * Separado para ser testável sem banco.
 */
export function buildConsentState(
  rows: Array<{ purpose: string; grantedAt: Date; revokedAt: Date | null }>,
): ConsentState {
  const latest = new Map<string, { grantedAt: Date; revokedAt: Date | null }>();
  for (const row of rows) {
    if (!latest.has(row.purpose)) {
      latest.set(row.purpose, { grantedAt: row.grantedAt, revokedAt: row.revokedAt });
    }
  }

  const statuses: ConsentStatus[] = CONSENT_PURPOSES.map((purpose) => {
    const hit = latest.get(purpose);
    const granted = Boolean(hit && !hit.revokedAt);
    return { purpose, granted, grantedAt: granted ? (hit?.grantedAt ?? null) : null };
  });

  const missingRequired = REQUIRED_CONSENT_PURPOSES.filter(
    (purpose) => !statuses.find((s) => s.purpose === purpose)?.granted,
  );

  return { complete: missingRequired.length === 0, missingRequired, statuses };
}

/** Finalidades pendentes para aceitar conteúdo de intake. */
export function missingIntakeConsents(statuses: ConsentStatus[]): ConsentPurpose[] {
  return missingConsentsFor(INTAKE_CONSENT_PURPOSES, statuses);
}

/** Finalidades pendentes para gravar conteúdo manual (sem IA). */
export function missingManualRecordConsents(statuses: ConsentStatus[]): ConsentPurpose[] {
  return missingConsentsFor(MANUAL_RECORD_CONSENT_PURPOSES, statuses);
}

/** Finalidades pendentes para gravar conteúdo que passa por IA. */
export function missingAiRecordConsents(statuses: ConsentStatus[]): ConsentPurpose[] {
  return missingConsentsFor(AI_RECORD_CONSENT_PURPOSES, statuses);
}

export function missingConsentsFor(
  required: readonly ConsentPurpose[],
  statuses: ConsentStatus[],
): ConsentPurpose[] {
  return required.filter(
    (purpose) => !statuses.find((s) => s.purpose === purpose)?.granted,
  );
}

/** Revogar é bloqueado só para finalidades obrigatórias. */
export function canRevokePurpose(purpose: ConsentPurpose): boolean {
  return !REQUIRED_CONSENT_PURPOSES.includes(purpose);
}

/** Versão vigente. Incrementar ao mudar qualquer texto de `CONSENT_TEXTS`. */
export const CONSENT_DOCUMENT_VERSION = "b2c-saude-v1";

export const CONSENT_REQUIRED_ERROR =
  "Precisamos do seu consentimento para tratar dados de saúde (LGPD art. 11) antes de continuar. Abra a aba Privacidade nas configurações.";
