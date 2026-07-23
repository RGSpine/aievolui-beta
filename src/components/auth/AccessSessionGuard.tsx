"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { logoutAction } from "@/app/actions/auth";
import { refreshAuthSessionClient } from "@/lib/auth-exchange-client";
import { ACCESS_SESSION_HEARTBEAT_MS } from "@/lib/access-session";
import { getOrCreateDeviceId } from "@/lib/device-id-client";

type Props = {
  children: React.ReactNode;
};

type AccessSessionErrorCode =
  | "ACCESS_LIMIT_EXCEEDED"
  | "ACCESS_SESSION_INVALID"
  | "CHECKOUT_REQUIRED";

async function parseAccessSessionError(
  res: Response,
): Promise<{
  message: string;
  errorCode?: AccessSessionErrorCode;
  redirectTo?: string;
}> {
  const data = await res.json().catch(() => ({}));
  return {
    message:
      typeof data?.error === "string"
        ? data.error
        : "Não foi possível validar o acesso deste dispositivo.",
    errorCode:
      data?.errorCode === "ACCESS_LIMIT_EXCEEDED" ||
      data?.errorCode === "ACCESS_SESSION_INVALID" ||
      data?.errorCode === "CHECKOUT_REQUIRED"
        ? data.errorCode
        : undefined,
    redirectTo:
      typeof data?.redirectTo === "string" ? data.redirectTo : undefined,
  };
}

export function AccessSessionGuard({ children }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const onPlanos =
    pathname === "/dashboard/planos" || pathname?.startsWith("/dashboard/planos/");
  const [ready, setReady] = useState(onPlanos);

  useEffect(() => {
    let cancelled = false;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

    async function signOutAndRedirect(message: string) {
      toast.error(message, { duration: 8000 });
      try {
        await logoutAction();
      } catch {
        // ignore
      }
      router.replace(`/login?reason=access_limit`);
    }

    async function registerSession(): Promise<boolean> {
      const deviceId = getOrCreateDeviceId();
      if (!deviceId) return onPlanos;

      const claim = Boolean(onPlanos);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8_000);
      let res: Response;
      try {
        res = await fetch("/api/access-session", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId, platform: "web", claim }),
          signal: controller.signal,
        });
      } catch {
        return onPlanos;
      } finally {
        clearTimeout(timer);
      }

      if (res.ok) return true;

      const { message, errorCode, redirectTo } = await parseAccessSessionError(res);
      if (onPlanos) {
        console.warn("[AccessSessionGuard] Sessão opcional em /planos:", message);
        return true;
      }

      if (res.status === 402 || errorCode === "CHECKOUT_REQUIRED") {
        router.replace(redirectTo ?? "/dashboard/planos?from=signup");
        return false;
      }

      if (res.status === 409 && errorCode === "ACCESS_LIMIT_EXCEEDED") {
        await signOutAndRedirect(message);
        return false;
      }

      if (res.status === 401) {
        router.replace("/login");
        return false;
      }

      console.warn("[AccessSessionGuard] Falha ao registrar sessão:", message);
      toast.error(message, { duration: 8000 });
      router.replace("/login?reason=access_limit");
      return false;
    }

    async function heartbeat(): Promise<void> {
      if (onPlanos) return;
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
        await refreshAuthSessionClient();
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

    // Em /planos: UI imediata + claim leve (sem refresh em loop no focus).
    if (onPlanos) {
      setReady(true);
      void registerSession();
      return () => {
        cancelled = true;
      };
    }

    setReady(false);

    async function onForeground(): Promise<void> {
      if (cancelled) return;
      await refreshAuthSessionClient();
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
      await refreshAuthSessionClient();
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
  }, [router, onPlanos]);

  if (!ready) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return <>{children}</>;
}
