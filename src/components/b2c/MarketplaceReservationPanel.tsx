"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock3, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  bookScheduleSlot,
  confirmMarketplaceBooking,
  getMarketplaceReservation,
  releaseMarketplaceHold,
} from "@/app/actions/marketplace";
import type { MarketplaceReservationView } from "@/app/actions/marketplace";
import { formatBrl, formatSlotChipLabel } from "@/lib/marketplace/display";
import { SLOT_HOLD_MINUTES } from "@/lib/marketplace/paths";

type Props = { slotId: string };

function reservationData(result: MarketplaceReservationView) {
  return result.success ? result.data : null;
}

export function MarketplaceReservationPanel({ slotId }: Props) {
  const router = useRouter();
  const [view, setView] = useState<MarketplaceReservationView | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    startTransition(async () => {
      const existing = await getMarketplaceReservation({ slotId });
      if (existing.success) {
        setView(existing);
        return;
      }
      const booked = await bookScheduleSlot({ slotId });
      if (!booked.success) {
        if (booked.error.includes("login")) {
          router.replace(
            `/paciente/login?redirect=${encodeURIComponent(`/reservar?slot=${slotId}`)}`,
          );
          return;
        }
        setView(booked);
        return;
      }
      const held = await getMarketplaceReservation({ slotId });
      setView(held);
    });
  }, [router, slotId]);

  const data = view ? reservationData(view) : null;

  function confirm() {
    startTransition(async () => {
      const result = await confirmMarketplaceBooking({ slotId });
      setView(result);
      if (result.success) toast.success("Reserva confirmada na agenda.");
      else toast.error(result.error);
    });
  }

  function release() {
    startTransition(async () => {
      const result = await releaseMarketplaceHold({ slotId });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.message("Horário liberado.");
      router.replace("/buscar");
    });
  }

  if (!view) {
    return (
      <div className="flex min-h-[12rem] items-center justify-center rounded-xl border border-border bg-card">
        <Loader2 className="h-5 w-5 animate-spin text-clinical" aria-hidden />
        <span className="sr-only">Carregando reserva</span>
      </div>
    );
  }

  if (!data) {
    return (
      <section className="rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-elevation-1)]">
        <p className="text-sm text-foreground">{view.success ? "" : view.error}</p>
        <Button asChild variant="outline" className="mt-4 min-h-[2.75rem]">
          <Link href="/buscar">Voltar à busca</Link>
        </Button>
      </section>
    );
  }

  const confirmed = data.status === "confirmed";

  return (
    <section className="rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-elevation-1)]">
      <div className="flex items-start gap-3">
        {confirmed ? (
          <CheckCircle2 className="mt-0.5 h-5 w-5 text-success" aria-hidden />
        ) : (
          <Clock3 className="mt-0.5 h-5 w-5 text-clinical" aria-hidden />
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-semibold text-foreground">
            {confirmed ? "Reserva confirmada" : `Horário reservado por ${SLOT_HOLD_MINUTES} min`}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{data.professionalName}</p>
          <p className="mt-2 text-sm text-foreground">{formatSlotChipLabel(data.datetime)}</p>
          <p className="mt-1 text-sm font-semibold text-foreground">
            {formatBrl(data.effectivePrice)}
            {data.yieldActive && data.discountPrice != null ? (
              <span className="ml-2 text-xs font-normal text-muted-foreground line-through">
                {formatBrl(data.basePrice)}
              </span>
            ) : null}
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        {confirmed ? (
          <Button asChild className="min-h-[2.75rem]" variant="clinical">
            <Link href="/buscar">Buscar outro horário</Link>
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant="clinical"
              className="min-h-[2.75rem]"
              disabled={isPending}
              onClick={confirm}
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              Confirmar reserva
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-[2.75rem]"
              disabled={isPending}
              onClick={release}
            >
              Liberar horário
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
