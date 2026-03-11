"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

export function UpgradeButton({
  className,
  children = "Assinar",
  planType,
  interval,
}: {
  className?: string;
  children?: React.ReactNode;
  planType?: "STARTER" | "PRO";
  interval?: "MONTHLY" | "ANNUAL";
}) {
  const [loading, setLoading] = useState(false);

  const handleUpgrade = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planType: planType ?? "PRO",
          interval: interval ?? "MONTHLY",
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error ?? "Erro ao iniciar checkout.");
        setLoading(false);
        return;
      }

      if (data.url) {
        toast.success("Redirecionando para o checkout...");
        window.location.href = data.url;
        return;
      }

      toast.error("Resposta inválida do servidor.");
      setLoading(false);
    } catch (err) {
      console.error("[UpgradeButton]", err);
      toast.error("Erro de conexão. Tente novamente.");
      setLoading(false);
    }
  };

  return (
    <Button
      onClick={handleUpgrade}
      disabled={loading}
      className={
        className ??
        "w-full bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white shadow-lg hover:shadow-xl transition-all font-semibold"
      }
    >
      {loading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" />
          Redirecionando...
        </>
      ) : (
        <>
          <Sparkles className="w-4 h-4" />
          {children}
        </>
      )}
    </Button>
  );
}
