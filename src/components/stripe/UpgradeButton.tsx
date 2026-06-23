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
  couponCode,
  onCouponAlreadyUsed,
}: {
  className?: string;
  children?: React.ReactNode;
  planType?: "STARTER" | "PRO" | "STARTER_CLINICA" | "PRO_CLINICA";
  interval?: "MONTHLY" | "ANNUAL";
  couponCode?: string;
  onCouponAlreadyUsed?: () => void;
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
          couponCode: couponCode?.trim() || undefined,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data?.errorCode === "COUPON_ALREADY_USED") {
          onCouponAlreadyUsed?.();
          toast.error("Você já usou seu cupom único.");
          setLoading(false);
          return;
        }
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
        "w-full bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white shadow-lg hover:shadow-xl transition-all font-semibold"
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
