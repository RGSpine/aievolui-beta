"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { bookScheduleSlot } from "@/app/actions/marketplace";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  slotId: string;
  className?: string;
  label?: string;
};

/**
 * Reserva o horário na vitrine e encaminha ao Mapa de Saúde (fluxo B2C).
 */
export function BookToHealthMapButton({
  slotId,
  className,
  label = "Agendar e Adicionar ao Mapa de Saúde",
}: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await bookScheduleSlot({ slotId });
      if (!result.success) {
        if (result.error.toLowerCase().includes("login")) {
          router.push(
            `/paciente/login?redirect=${encodeURIComponent(`/reservar?slot=${slotId}`)}`,
          );
          return;
        }
        toast.error(result.error);
        return;
      }
      toast.success("Horário reservado. Continue no Mapa de Saúde.");
      router.push(
        `/mapa-saude?agendado=1&slot=${encodeURIComponent(slotId)}`,
      );
    } catch {
      toast.error("Não foi possível agendar este horário.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      variant="clinical"
      disabled={busy}
      onClick={() => void handleClick()}
      className={cn("min-h-[2.75rem] w-full", className)}
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : null}
      {label}
    </Button>
  );
}
