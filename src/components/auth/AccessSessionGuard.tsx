"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import {
  ACCESS_SESSION_HEARTBEAT_MS,
} from "@/lib/access-session";
import { getOrCreateDeviceId } from "@/lib/device-id-client";

type Props = {
  children: React.ReactNode;
};

export function AccessSessionGuard({ children }: Props) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const registeredRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

    async function signOutAndRedirect(message: string) {
      toast.error(message, { duration: 8000 });
      try {
        const supabase = createSupabaseBrowserClient();
        await supabase.auth.signOut();
      } catch {
        // ignore
      }
      router.replace(`/login?reason=access_limit`);
    }

    async function registerSession(): Promise<boolean> {
      const deviceId = getOrCreateDeviceId();
      if (!deviceId) return false;

      const res = await fetch("/api/access-session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId, platform: "web" }),
      });

      if (res.ok) return true;

      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data?.errorCode === "ACCESS_LIMIT_EXCEEDED") {
        await signOutAndRedirect(
          typeof data.error === "string"
            ? data.error
            : "Limite de acessos simultâneos atingido para este plano.",
        );
        return false;
      }

      if (res.status === 401) {
        router.replace("/login");
        return false;
      }

      console.warn("[AccessSessionGuard] Falha ao registrar sessão:", data);
      return true;
    }

    async function heartbeat(): Promise<void> {
      const deviceId = getOrCreateDeviceId();
      if (!deviceId) return;

      const res = await fetch("/api/access-session", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId }),
      });

      if (res.status === 409) {
        await signOutAndRedirect(
          "Sua sessão foi encerrada porque outro dispositivo assumiu o acesso desta conta.",
        );
      }
    }

    void (async () => {
      if (registeredRef.current) {
        setReady(true);
        return;
      }
      registeredRef.current = true;

      const ok = await registerSession();
      if (cancelled) return;
      if (!ok) return;

      heartbeatTimer = setInterval(() => {
        void heartbeat();
      }, ACCESS_SESSION_HEARTBEAT_MS);

      setReady(true);
    })();

    return () => {
      cancelled = true;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
    };
  }, [router]);

  if (!ready) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return <>{children}</>;
}
