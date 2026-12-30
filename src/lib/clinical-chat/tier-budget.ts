/**
 * Orçamento de contexto por tier (testável, sem dependência de Prisma).
 *
 * Módulo separado de `build-patient-context.ts` porque aquele arquivo importa
 * Prisma e `server-only` — o que tornaria impossível testar o CORTE, que é
 * justamente a parte que ninguém testava (lacuna 1).
 *
 * Regra central: o corte segue `CONTEXT_TIER_RANK`, nunca a ordem de chegada.
 * E tiers clínicos (T1–T4) têm piso (`CONTEXT_TIER_FLOOR`): degradam, não somem.
 */
import { CHAT_TOTAL_BUDGET } from "@/lib/clinical-chat/constants";
import {
  CLINICAL_TIERS_RESERVED_SHARE,
  CONTEXT_TIER_BUDGET,
  CONTEXT_TIER_FLOOR,
  CONTEXT_TIER_RANK,
  type ContextTier,
} from "@/lib/clinical-chat/context-hierarchy";

export class TierBudget {
  private remainingTotal: number;
  private remainingTier: Partial<Record<ContextTier, number>>;
  readonly degraded: ContextTier[] = [];

  constructor(total = CHAT_TOTAL_BUDGET) {
    this.remainingTotal = total;
    this.remainingTier = { ...CONTEXT_TIER_BUDGET };
  }

  /** Espaço disponível para o tier.
   *
   * Ordem das regras: (1) saldo do próprio tier, (2) padrão global, (3) piso
   * clínico como último recurso quando o total já esgotou. O piso só pode
   * AUMENTAR o espaço — nunca derrubar um `room` que já caberia, senão um tier
   * com teto maior que o orçamento total passaria a ser cortado ainda mais.
   */
  room(tier: ContextTier): number {
    const available = Math.min(
      this.remainingTotal,
      this.remainingTier[tier] ?? this.remainingTotal,
    );
    const floor = CONTEXT_TIER_FLOOR[tier];
    if (floor && floor > 0 && this.remainingTotal >= floor) {
      return Math.max(available, floor);
    }
    return available;
  }

  /**
   * Consome. Retorna o texto que caberia; se cortou, marca o tier como degradado.
   * `minRoom` evita bloco inútil (ex.: cabeçalho sem corpo).
   */
  take(tier: ContextTier, header: string, body: string, minRoom = 120): string | null {
    const room = this.room(tier);
    if (room < minRoom + header.length) {
      this.markDegraded(tier);
      return null;
    }
    const bodyRoom = room - header.length;
    let slice = body;
    if (body.length > bodyRoom) {
      slice = `${body.slice(0, bodyRoom)}…`;
      this.markDegraded(tier);
    }
    const used = header.length + slice.length;
    this.remainingTotal = Math.max(0, this.remainingTotal - used);
    this.remainingTier[tier] = (this.remainingTier[tier] ?? 0) - used;
    return header + slice;
  }

  markDegraded(tier: ContextTier) {
    if (!this.degraded.includes(tier)) this.degraded.push(tier);
  }

  /** Ordenado por prioridade — usado nos avisos ao profissional. */
  degradedByPriority(): ContextTier[] {
    return [...this.degraded].sort(
      (a, b) => CONTEXT_TIER_RANK[a] - CONTEXT_TIER_RANK[b],
    );
  }

  /** Libera espaço reservado para tiers clínicos quando o total aperta. */
  reserveForClinical(): number {
    return Math.round(CHAT_TOTAL_BUDGET * CLINICAL_TIERS_RESERVED_SHARE);
  }
}
