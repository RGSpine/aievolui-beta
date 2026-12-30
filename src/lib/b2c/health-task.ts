/**
 * Regras puras de tarefa do Mapa de Saúde (testáveis sem React).
 */

export type HealthTaskLike = {
  isCompleted: boolean;
  scheduledTime: string | null;
};

/**
 * Tarefa é "atrasada" quando tem data no passado e ainda não foi concluída.
 * Sem data (`scheduledTime: null`) nunca atrasa — é um lembrete em aberto.
 */
export function isTaskOverdue(task: HealthTaskLike, now = Date.now()): boolean {
  if (task.isCompleted || !task.scheduledTime) return false;
  const time = new Date(task.scheduledTime).getTime();
  return Number.isFinite(time) && time < now;
}
