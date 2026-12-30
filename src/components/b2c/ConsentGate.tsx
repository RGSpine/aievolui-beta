"use client";

import { useEffect, useState, useTransition } from "react";
import { ShieldCheck, ShieldAlert, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  getMyConsentState,
  grantMyConsent,
  revokeMyConsent,
} from "@/app/actions/consent";
import { CONSENT_TEXTS } from "@/lib/b2c/consent-rules";

type ConsentStatus = {
  purpose: string;
  granted: boolean;
  grantedAt: string | null;
};

type State = {
  complete: boolean;
  missingRequired: string[];
  statuses: ConsentStatus[];
  documentVersion: string;
};

/**
 * Bloco de consentimento de dados sensíveis — LGPD art. 11, I.
 *
 * Por que é um bloco por finalidade e não um "aceito tudo":
 * o consentimento para dado sensível precisa ser específico e destacado. Um
 * único checkbox agregando histórico + IA + compartilhamento não seria
 * consentimento informado, e não sobreviveria a uma fiscalização.
 *
 * `mode="blocking"` impede a área de saúde de ser usada enquanto a finalidade
 * obrigatória (guardar histórico) não estiver consentida. `mode="manage"`
 * apenas exibe e permite revogar, para a aba de privacidade.
 */
export function ConsentGate({
  mode = "blocking",
  initial,
}: {
  mode?: "blocking" | "manage";
  initial?: State | null;
}) {
  const router = useRouter();
  const [state, setState] = useState<State | null>(initial ?? null);
  const [loading, setLoading] = useState(!initial);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [guardian, setGuardian] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (initial) return;
    let cancelled = false;
    void (async () => {
      const res = await getMyConsentState();
      if (cancelled) return;
      if (res.success) setState(res.data as State);
      else toast.error(res.error);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [initial]);

  function accept(purpose: string) {
    if (!state) return;
    if (!checked[purpose]) {
      toast.error("Marque a autorização antes de continuar.");
      return;
    }
    startTransition(async () => {
      const res = await grantMyConsent({
        purpose,
        accepted: true,
        documentVersion: state.documentVersion,
        guardianNote: guardian.trim() || undefined,
      });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Consentimento registrado.");
      const next = await getMyConsentState();
      if (next.success) setState(next.data as State);
      router.refresh();
    });
  }

  function revoke(purpose: string) {
    startTransition(async () => {
      const res = await revokeMyConsent({ purpose });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Consentimento revogado. O tratamento futuro foi interrompido.");
      setChecked((prev) => ({ ...prev, [purpose]: false }));
      const next = await getMyConsentState();
      if (next.success) setState(next.data as State);
      router.refresh();
    });
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        Verificando consentimentos…
      </div>
    );
  }

  if (!state) return null;

  // No modo bloqueante, se tudo já está consentido não ocupamos a tela.
  if (mode === "blocking" && state.complete) return null;

  return (
    <section
      aria-labelledby="consent-heading"
      className="rounded-xl border border-border bg-card p-4 md:p-5 space-y-4"
    >
      <header className="flex items-start gap-2">
        <ShieldCheck className="mt-0.5 h-5 w-5 text-primary shrink-0" aria-hidden />
        <div>
          <h2 id="consent-heading" className="text-base font-semibold text-foreground">
            Autorização para tratar dados de saúde
          </h2>
          <p className="text-sm text-muted-foreground">
            Dados de saúde são dados sensíveis (LGPD art. 5º, II). Precisamos da sua autorização
            específica para cada finalidade abaixo — uma não vale pela outra, e você pode revogar
            quando quiser.
          </p>
        </div>
      </header>

      <ul className="space-y-3">
        {CONSENT_TEXTS.map((text) => {
          const status = state.statuses.find((s) => s.purpose === text.purpose);
          const granted = status?.granted ?? false;
          return (
            <li
              key={text.purpose}
              className={cn(
                "rounded-lg border p-3",
                granted ? "border-success/40 bg-success/5" : "border-border",
              )}
            >
              <div className="flex items-start gap-2">
                {granted ? (
                  <ShieldCheck className="mt-0.5 h-4 w-4 text-success shrink-0" aria-hidden />
                ) : (
                  <ShieldAlert className="mt-0.5 h-4 w-4 text-muted-foreground shrink-0" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{text.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{text.body}</p>
                  <p className="mt-1 text-xs text-muted-foreground italic">{text.consequence}</p>

                  {granted ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {!text.required ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={pending}
                          onClick={() => revoke(text.purpose)}
                        >
                          Revogar
                        </Button>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Base para guardar seu histórico. Para remover, exclua os dados ou a conta.
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="mt-2 space-y-2">
                      <label className="flex items-start gap-2 text-xs text-foreground">
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4"
                          checked={checked[text.purpose] ?? false}
                          disabled={pending}
                          onChange={(e) =>
                            setChecked((prev) => ({ ...prev, [text.purpose]: e.target.checked }))
                          }
                        />
                        <span>Li e autorizo esta finalidade específica.</span>
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        disabled={pending || !checked[text.purpose]}
                        onClick={() => accept(text.purpose)}
                      >
                        {pending ? "Registrando…" : "Autorizar"}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {CONSENT_TEXTS.some((t) => t.required && !state.statuses.find((s) => s.purpose === t.purpose)?.granted) ? (
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <label className="text-xs font-medium text-foreground" htmlFor="consent-guardian">
            Se este perfil é de um menor de 18 anos, identifique o responsável (art. 14)
          </label>
          <input
            id="consent-guardian"
            className="mt-1 w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
            placeholder="Nome e vínculo do responsável (ex.: Ana Silva — mãe)"
            value={guardian}
            maxLength={200}
            disabled={pending}
            onChange={(e) => setGuardian(e.target.value)}
          />
        </div>
      ) : null}

      <p className="text-[11px] text-muted-foreground">
        Registramos data, versão do texto e origem técnica de cada autorização. Revogar interrompe o
        tratamento futuro; os registros clínicos já guardados permanecem por obrigação legal de guarda
        de prontuário (LGPD art. 16, I).
      </p>
    </section>
  );
}
