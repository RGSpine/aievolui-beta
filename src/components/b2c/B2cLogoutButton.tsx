"use client";

import { useState } from "react";
import { Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";
import { logoutB2cPatientAction } from "@/app/actions/b2c-health";
import { performClientLogout } from "@/lib/auth/client-logout";
import { hardNavigate } from "@/lib/auth/ensure-session-client";
import { cn } from "@/lib/utils";

type Props = {
  className?: string;
};

/**
 * Encerra a sessão do paciente e volta ao gateway `/` (pro × paciente).
 * Sempre sai: se a Server Action falhar (rede/WebView), a rota
 * `/api/auth/logout` expira os cookies na resposta.
 */
export function B2cLogoutButton({ className }: Props) {
  const [pending, setPending] = useState(false);

  async function onLogout() {
    if (pending) return;
    setPending(true);
    let ok = false;
    try {
      const result = await logoutB2cPatientAction();
      ok = result.success;
      if (!result.success) {
        toast.error(result.error ?? "Não foi possível sair.");
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      // Fallback: rota de logout (expira auth + cookies auxiliares).
      const fallback = await performClientLogout();
      ok = fallback.ok;
    }
    if (!ok) {
      toast.error("Erro ao sair. Tente de novo.");
      setPending(false);
      return;
    }
    toast.success("Sessão encerrada.");
    hardNavigate("/");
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
