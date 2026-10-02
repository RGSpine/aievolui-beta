"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { registerMarketplacePatient } from "@/app/actions/marketplace-patient-auth";
import { safeMarketplaceRedirect } from "@/lib/marketplace/paths";

export function PatientSignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = safeMarketplaceRedirect(searchParams.get("redirect")) ?? "/buscar";
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await registerMarketplacePatient({
        name,
        email,
        password,
        redirect: redirectTo,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      if (result.needsEmailConfirmation) {
        toast.message("Confirme o e-mail para entrar e concluir a reserva.");
        router.replace(`/login?redirect=${encodeURIComponent(redirectTo)}`);
        return;
      }
      toast.success("Conta criada.");
      router.replace(result.redirectTo);
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mx-auto w-full max-w-md space-y-4 rounded-xl border border-border bg-card p-6 shadow-[var(--shadow-elevation-1)]"
    >
      <div className="space-y-1">
        <h1 className="text-xl font-semibold text-foreground">Criar conta de paciente</h1>
        <p className="text-sm text-muted-foreground">
          Use estes dados para reservar horários com desconto.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="patient-name">Nome</Label>
        <Input
          id="patient-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="h-11 min-touch"
          autoComplete="name"
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="patient-email">E-mail</Label>
        <Input
          id="patient-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-11 min-touch"
          autoComplete="email"
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="patient-password">Senha</Label>
        <Input
          id="patient-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-11 min-touch"
          autoComplete="new-password"
          required
          minLength={6}
        />
      </div>
      <Button type="submit" disabled={isPending} className="min-h-[2.75rem] w-full" variant="clinical">
        {isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        Criar conta
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Já tem conta?{" "}
        <Link
          href={`/login?redirect=${encodeURIComponent(redirectTo)}`}
          className="text-primary hover:text-primary/80"
        >
          Entrar
        </Link>
      </p>
    </form>
  );
}
