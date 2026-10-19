"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { bookShowcaseAgendaOpening } from "@/app/actions/showcase-agenda";
import { Button } from "@/components/ui/button";

export function BookAgendaOpeningButton({
  profileId,
  startAt,
}: {
  profileId: string;
  startAt: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleClick() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await bookShowcaseAgendaOpening({ profileId, startAt });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Consulta marcada na agenda do profissional.");
      router.refresh();
    } catch {
      toast.error("Não foi possível marcar este horário.");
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
      className="min-h-[2.75rem]"
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      Marcar este horário
    </Button>
  );
}
