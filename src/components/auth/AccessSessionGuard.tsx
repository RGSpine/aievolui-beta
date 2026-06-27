"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { ACCESS_SESSION_HEARTBEAT_MS } from "@/lib/access-session";
import { getOrCreateDeviceId } from "@/lib/device-id-client";

type Props = {
  children: React.ReactNode;
};

type AccessSessionErrorCode = "ACCESS_LIMIT_EXCEEDED" | "ACCESS_SESSION_INVALID";

async function parseAccessSessionError(
  res: Response,
): Promise<{ message: string; errorCode?: AccessSessionErrorCode }> {
  const data = await res.json().catch(() => ({}));
  return {
    message:
      typeof data?.error === "string"
        ? data.error
        : "Não foi possível validar o acesso deste dispositivo.",
    errorCode:
      data?.errorCode === "ACCESS_LIMIT_EXCEEDED" ||
      data?.errorCode === "ACCESS_SESSION_INVALID"
        ? data.errorCode
        : undefined,
  };
}

export function AccessSessionGuard({ children }: Props) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const registeredRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

    async function refreshSupabaseSession(): Promise<void> {
      try {
        const supabase = createSupabaseBrowserClient();
        await supabase.auth.getSession();
      } catch {
        // ignore
      }
    }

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
        body: JSON.stringify({ deviceId, platform: "web", claim: false }),
      });

      if (res.ok) return true;

      const { message, errorCode } = await parseAccessSessionError(res);
      if (res.status === 409 && errorCode === "ACCESS_LIMIT_EXCEEDED") {
        await signOutAndRedirect(message);
        return false;
      }

      if (res.status === 401) {
        router.replace("/login");
        return false;
      }

      console.warn("[AccessSessionGuard] Falha ao registrar sessão:", message);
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

      if (res.ok) return;

      if (res.status === 401) {
        await refreshSupabaseSession();
        const retry = await fetch("/api/access-session", {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId }),
        });
        if (retry.ok) return;
      }

      const { message, errorCode } = await parseAccessSessionError(res);
      if (res.status === 409 && errorCode === "ACCESS_LIMIT_EXCEEDED") {
        await signOutAndRedirect(
          message ||
            "Sua sessão foi encerrada porque outro dispositivo assumiu o acesso desta conta.",
        );
      }
    }

    async function onForeground(): Promise<void> {
      if (cancelled) return;
      await refreshSupabaseSession();
      await registerSession();
      await heartbeat();
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void onForeground();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onForeground);

    void (async () => {
      if (registeredRef.current) {
        setReady(true);
        return;
      }
      registeredRef.current = true;

      await refreshSupabaseSession();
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
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onForeground);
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
