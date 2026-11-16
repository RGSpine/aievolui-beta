"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { acceptFamilyInvite } from "@/app/actions/family";
import { Button } from "@/components/ui/button";

export function AcceptFamilyInviteCard({
  token,
  isAuthenticated,
  loginHref,
}: {
  token: string;
  isAuthenticated: boolean;
  loginHref: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [accepted, setAccepted] = useState<string | null>(null);

  function onAccept() {
    startTransition(async () => {
      const result = await acceptFamilyInvite({ token });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setAccepted(result.profileName);
      toast.success(`Agora você cuida de ${result.profileName}.`);
      router.refresh();
      router.push("/mapa-saude");
    });
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/12 text-primary">
        <ShieldCheck className="h-5 w-5" aria-hidden />
      </span>
      <h1 className="mt-4 text-xl font-semibold tracking-tight text-foreground">
        Convite de cuidado compartilhado
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Alguém confiou a você o acesso a um perfil de saúde no AI.Evolui. Aceitar
        significa que você poderá acompanhar esse perfil com o seu próprio login
        — o acesso pode ser revogado pelo titular a qualquer momento.
      </p>

      <div className="mt-5">
        {!isAuthenticated ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Entre com a conta criada com o e-mail do convite para aceitar.
            </p>
            <Button asChild className="w-full">
              <Link href={loginHref}>Entrar para aceitar</Link>
            </Button>
          </div>
        ) : accepted ? (
          <p className="rounded-lg border border-success/30 bg-success/5 px-3 py-2 text-sm text-foreground">
            Convite aceito para {accepted}. Abrindo o mapa…
          </p>
        ) : (
          <Button
            type="button"
            onClick={onAccept}
            disabled={pending}
            className="w-full"
          >
            {pending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <UserPlus className="mr-2 h-4 w-4" aria-hidden />
            )}
            Aceitar convite
          </Button>
        )}
      </div>

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Se o convite expirou, peça um novo link para o titular. Convites são
        vinculados ao e-mail informado pelo titular (LGPD art. 14 para dados de
        menores).
      </p>
    </div>
  );
}
