"use client";

import { useState } from "react";
import { Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";
import { logoutB2cPatientAction } from "@/app/actions/b2c-health";
import { hardNavigate } from "@/lib/auth/ensure-session-client";
import { cn } from "@/lib/utils";

type Props = {
  className?: string;
};

/**
 * Encerra a sessão do paciente e volta ao gateway `/` (pro × paciente).
 */
export function B2cLogoutButton({ className }: Props) {
  const [pending, setPending] = useState(false);

  async function onLogout() {
    if (pending) return;
    setPending(true);
    try {
      const result = await logoutB2cPatientAction();
      if (!result.success) {
        toast.error(result.error ?? "Não foi possível sair.");
        setPending(false);
        return;
      }
      toast.success("Sessão encerrada.");
      hardNavigate("/");
    } catch {
      toast.error("Erro ao sair. Tente de novo.");
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => void onLogout()}
      className={cn(
        "inline-flex min-h-[2.75rem] items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
        className,
      )}
    >
      {pending ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : (
        <LogOut className="h-4 w-4" aria-hidden />
      )}
      Sair
    </button>
  );
}
