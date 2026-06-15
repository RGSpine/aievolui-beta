/** Limites do chat clínico — contexto IA, armazenamento e retenção (LGPD). */

/** Mensagens enviadas ao Gemini em cada nova pergunta (memória da conversa). */
export const CHAT_HISTORY_MESSAGES = 12;

/** Máximo de mensagens persistidas por thread profissional + paciente. */
export const CHAT_STORED_MESSAGES_MAX = 100;

/** Mensagens mais antigas que este período são removidas automaticamente. */
export const CHAT_RETENTION_MONTHS = 6;

export const CHAT_MAX_EVOLUTION_ROWS = 15;
export const CHAT_MAX_CHARS_PER_ROW = 3000;
export const CHAT_MAX_EXAM_ROWS = 12;
export const CHAT_MAX_CHARS_PER_EXAM = 2500;
export const CHAT_MAX_METRIC_ROWS = 24;
export const CHAT_TOTAL_BUDGET = 42_000;
