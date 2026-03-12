"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function AuthConfirmPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50 dark:bg-slate-950">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-4" />
          <p className="text-slate-600 dark:text-slate-400">Carregando...</p>
        </div>
      }
    >
      <AuthConfirmContent />
    </Suspense>
  );
}

function AuthConfirmContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleConfirm = async () => {
      const supabase = createSupabaseBrowserClient();

      const code = searchParams.get("code");
      const tokenHash = searchParams.get("token_hash");
      const type = searchParams.get("type");

      try {
        // Fluxo 1: verifyOtp com token_hash (link com token_hash no query)
        if (tokenHash && type) {
          const { error: verifyError } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: type as "email" | "magiclink" | "recovery",
          });
          if (verifyError) throw verifyError;
          toast.success("E-mail confirmado! Redirecionando...");
          router.replace("/dashboard/planos");
          return;
        }

        // Fluxo 2: exchangeCodeForSession (PKCE - code no query)
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
          toast.success("E-mail confirmado! Redirecionando...");
          router.replace("/dashboard/planos");
          return;
        }

        // Fluxo 3: Hash (#access_token=...) - cliente detecta automaticamente (detectSessionInUrl)
        const hash = typeof window !== "undefined" ? window.location.hash : "";
        if (hash) {
          await new Promise((r) => setTimeout(r, 100)); // Aguarda o cliente processar o hash
        }
        const { data } = await supabase.auth.getSession();
        if (data.session) {
          toast.success("E-mail confirmado! Redirecionando...");
          router.replace("/dashboard/planos");
          return;
        }

        setError("Link inválido ou expirado. Faça login ou solicite um novo e-mail de confirmação.");
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Erro ao confirmar e-mail";
        console.error("[auth/confirm]", err);
        setError(msg);
        toast.error("Link inválido ou expirado. Tente fazer login ou reenvie o e-mail de confirmação.");
      }
    };

    handleConfirm();
  }, [router, searchParams]);

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50 dark:bg-slate-950">
        <p className="text-slate-600 dark:text-slate-400 text-center mb-6">{error}</p>
        <a
          href="/login"
          className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
        >
          Ir para o login
        </a>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50 dark:bg-slate-950">
      <Loader2 className="w-8 h-8 animate-spin text-blue-500 mb-4" />
      <p className="text-slate-600 dark:text-slate-400">Confirmando seu e-mail...</p>
    </div>
  );
}
