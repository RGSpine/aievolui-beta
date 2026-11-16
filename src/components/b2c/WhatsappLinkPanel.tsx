"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Copy, Loader2, MessageCircle, Smartphone } from "lucide-react";
import { toast } from "sonner";
import {
  generateWhatsappLinkCode,
  getWhatsappLinkStatus,
  unlinkWhatsapp,
} from "@/app/actions/whatsapp-link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Painel de vínculo do WhatsApp (Onda 2, PR 1).
 * Cadastro acontece no app; aqui só nasce o código curto que a pessoa
 * envia (`vincular ABCD-1234`) para o número da AI.Evolui.
 */

type LinkStatus =
  | { state: "loading" }
  | { state: "unlinked" }
  | { state: "linked"; phone: string; linkedAt: string | null; role: string }
  | { state: "error"; message: string };

type GeneratedCode = {
  code: string;
  expiresAt: string;
  waLink: string | null;
};

export function WhatsappLinkPanel() {
  const [status, setStatus] = useState<LinkStatus>({ state: "loading" });
  const [generated, setGenerated] = useState<GeneratedCode | null>(null);
  const [pending, startTransition] = useTransition();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    void getWhatsappLinkStatus().then((result) => {
      if (!alive) return;
      if (!result.success) {
        setStatus({ state: "error", message: result.error });
        return;
      }
      if (result.linked) {
        setStatus({
          state: "linked",
          phone: result.phoneE164,
          linkedAt: result.linkedAt,
          role: result.role,
        });
      } else {
        setStatus({ state: "unlinked" });
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  function generate() {
    startTransition(async () => {
      const result = await generateWhatsappLinkCode();
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setGenerated({
        code: result.code,
        expiresAt: result.expiresAt,
        waLink: result.waLink,
      });
      setCopied(false);
    });
  }

  function copyCode() {
    if (!generated) return;
    void navigator.clipboard.writeText(`vincular ${generated.code}`).then(() => {
      setCopied(true);
      toast.success("Comando copiado. Cole no WhatsApp da AI.Evolui.");
    });
  }

  function unlink() {
    startTransition(async () => {
      const result = await unlinkWhatsapp();
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setGenerated(null);
      setStatus({ state: "unlinked" });
      toast.success("WhatsApp desvinculado.");
    });
  }

  if (status.state === "loading") {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        Verificando vínculo…
      </div>
    );
  }

  if (status.state === "error") {
    return <p className="text-sm text-destructive">{status.message}</p>;
  }

  if (status.state === "linked") {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <Smartphone className="h-5 w-5 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">
              WhatsApp vinculado · {status.phone}
            </p>
            <p className="text-xs text-muted-foreground">
              {status.role === "pro" ? "Modo profissional" : "Modo família"}
              {status.linkedAt
                ? ` · desde ${new Date(status.linkedAt).toLocaleDateString("pt-BR")}`
                : ""}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={pending}
          onClick={unlink}
        >
          Desvincular este número
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ol className="space-y-2 text-sm text-foreground">
        <li>
          <span className="font-semibold">1.</span> Gere seu código aqui (vale 10
          minutos e só pode ser usado uma vez).
        </li>
        <li>
          <span className="font-semibold">2.</span> Abra o WhatsApp da AI.Evolui
          e envie o comando com o código.
        </li>
        <li>
          <span className="font-semibold">3.</span> Pronto — o mesmo Mapa de Saúde,
          agora pelo WhatsApp.
        </li>
      </ol>

      <Button
        type="button"
        className="min-h-11"
        disabled={pending}
        onClick={generate}
      >
        {pending ? "Gerando…" : generated ? "Gerar outro código" : "Gerar código"}
      </Button>

      {generated ? (
        <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Envie no WhatsApp
            </p>
            <p
              className={cn(
                "mt-1 select-all font-mono text-lg font-bold tracking-wider text-foreground",
              )}
            >
              vincular {generated.code}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Expira em{" "}
              {new Date(generated.expiresAt).toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
              })}
              .
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={copyCode}
            >
              {copied ? (
                <Check className="mr-2 h-4 w-4" aria-hidden />
              ) : (
                <Copy className="mr-2 h-4 w-4" aria-hidden />
              )}
              {copied ? "Copiado" : "Copiar comando"}
            </Button>
            {generated.waLink ? (
              <Button asChild className="min-h-11">
                <a href={generated.waLink} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="mr-2 h-4 w-4" aria-hidden />
                  Abrir WhatsApp
                </a>
              </Button>
            ) : null}
          </div>
          {!generated.waLink ? (
            <p className="text-xs text-muted-foreground">
              O número público da AI.Evolui ainda não está configurado neste
              ambiente — copie o comando e envie manualmente.
            </p>
          ) : null}
        </div>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Nunca pedimos senha pelo WhatsApp. Se alguém pedir, não responda e
        avise o suporte.
      </p>
    </div>
  );
}
