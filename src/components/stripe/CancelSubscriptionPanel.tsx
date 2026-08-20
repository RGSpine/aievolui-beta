"use client";

import { useState } from "react";
import { Ban, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  cancelMySubscription,
  type CancelMySubscriptionResult,
} from "@/app/actions/billing";

type Props = {
  hasStripeSubscription: boolean;
  currentPeriodEnd?: Date | null;
  className?: string;
  /**
   * Atualiza o estado local do plano (obrigatório em páginas client que
   * cacheiam `getCurrentPlan` — senão o banner/painel ficam stale).
   */
  onCanceled?: (result: CancelMySubscriptionResult) => void | Promise<void>;
};

function formatPeriodEnd(date: Date | null | undefined): string {
  if (!date) return "o fim do período já pago";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(date));
}

/**
 * Cancela a assinatura na Stripe a partir do AI.Evolui (sem apagar a conta).
 * Trial → cancelamento imediato; plano pago → fim no término do período.
 */
export function CancelSubscriptionPanel({
  hasStripeSubscription,
  currentPeriodEnd,
  className,
  onCanceled,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);

  if (!hasStripeSubscription) return null;

  async function handleCancel() {
    setLoading(true);
    try {
      const result = await cancelMySubscription();
      if (!result.success) {
        toast.error(result.error ?? "Não foi possível cancelar a assinatura.");
        return;
      }
      toast.success(result.message ?? "Assinatura cancelada.");
      setConfirming(false);
      if (onCanceled) {
        await onCanceled(result);
      } else {
        router.refresh();
        router.push("/dashboard/planos?billing=updated");
      }
    } catch {
      toast.error("Erro inesperado ao cancelar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className={className ?? "bg-card border-border"}>
      <CardHeader>
        <CardTitle className="text-foreground flex items-center gap-2 text-base">
          <Ban className="h-5 w-5" />
          Cancelar assinatura
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {!confirming ? (
          <>
            <p className="text-sm text-muted-foreground">
              Encerra a cobrança na Stripe mantendo a sua conta. Se estiver no teste
              grátis, o cancelamento é imediato e <strong>não haverá cobrança</strong>.
              Se já estiver no período pago, o acesso segue até{" "}
              {formatPeriodEnd(currentPeriodEnd)}.
            </p>
            <Button
              type="button"
              variant="outline"
              className="w-full border-border"
              onClick={() => setConfirming(true)}
            >
              <Ban className="h-4 w-4 mr-2" />
              Cancelar minha assinatura
            </Button>
          </>
        ) : (
          <div className="space-y-3">
            <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">
              Confirma o cancelamento na Stripe? Em teste grátis, a assinatura é
              encerrada agora. Em plano pago, o acesso permanece até{" "}
              {formatPeriodEnd(currentPeriodEnd)}.
            </div>
            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                disabled={loading}
                onClick={() => setConfirming(false)}
              >
                Voltar
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="flex-1"
                disabled={loading}
                onClick={() => void handleCancel()}
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Cancelando…
                  </>
                ) : (
                  "Confirmar cancelamento"
                )}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
