"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, Settings } from "lucide-react";
import { toast } from "sonner";

export function ManageSubscriptionButton({
  className,
  children = "Gerenciar Assinatura",
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const [loading, setLoading] = useState(false);

  const handleManage = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch("/api/stripe/portal", { method: "POST" });
      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error ?? "Erro ao abrir portal.");
        setLoading(false);
        return;
      }

      if (data.url) {
        toast.success("Redirecionando ao portal...");
        window.location.href = data.url;
        return;
      }

      toast.error("Resposta inválida do servidor.");
      setLoading(false);
    } catch (err) {
      console.error("[ManageSubscriptionButton]", err);
      toast.error("Erro de conexão. Tente novamente.");
      setLoading(false);
    }
  };

  return (
    <Button
      onClick={handleManage}
      disabled={loading}
      variant="outline"
      className={
        className ??
        "w-full bg-white text-black border-slate-300 hover:bg-slate-100 hover:text-black dark:bg-white dark:text-black dark:border-slate-300 dark:hover:bg-slate-100 font-medium"
      }
    >
      {loading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" />
          Redirecionando...
        </>
      ) : (
        <>
          <Settings className="w-4 h-4" />
          {children}
        </>
      )}
    </Button>
  );
}
