"use client";

/**
 * Diagnóstico da conexão Instagram ↔ Meta.
 *
 * Mostra check por check o que falta para poder publicar via API. Não publica
 * nada e não exibe o token em nenhum momento.
 */

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  CircleSlash,
  Loader2,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { checkInstagramConnection } from "@/app/actions/marketing";
import type {
  DiagnosticCheck,
  DiagnosticResult,
} from "@/lib/marketing/instagram/diagnose";

const STATUS_ICON = {
  ok: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />,
  warning: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />,
  error: <ShieldAlert className="h-4 w-4 shrink-0 text-destructive" />,
  skipped: <CircleSlash className="h-4 w-4 shrink-0 text-muted-foreground" />,
} as const;

const STATUS_LABEL: Record<DiagnosticCheck["status"], string> = {
  ok: "OK",
  warning: "Atenção",
  error: "Bloqueio",
  skipped: "Não verificado",
};

export function InstagramDiagnosticsPanel() {
  const [result, setResult] = useState<DiagnosticResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await checkInstagramConnection();
      if (!res.success) {
        setError(res.error);
        return;
      }
      setResult(res.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void run();
  }, [run]);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">Conexão com o Instagram</CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void run()}
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="mr-1 h-3.5 w-3.5" />
            )}
            Verificar de novo
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <p className="text-sm text-destructive">
              {error}
            </p>
          )}

          {loading && !result && (
            <p className="text-sm text-muted-foreground">
              Consultando a Graph API da Meta…
            </p>
          )}

          {result && (
            <>
              <div
                className={
                  result.canPublish
                    ? "rounded-md border border-emerald-600/40 bg-emerald-600/10 p-4"
                    : "rounded-md border border-amber-500/40 bg-amber-500/10 p-4"
                }
              >
                <p className="text-sm font-medium text-foreground">
                  {result.canPublish
                    ? "Pronto para publicar via API"
                    : "Ainda não é possível publicar via API"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {result.canPublish
                    ? "Conta profissional, Página vinculada e permissão de publicação presentes."
                    : "Resolva os itens marcados como Bloqueio abaixo. Nada é publicado até todos passarem."}
                </p>
              </div>

              <ul className="space-y-3">
                {result.checks.map((check) => (
                  <li
                    key={check.id}
                    className="flex gap-3 rounded-md border border-border p-3"
                  >
                    <span className="mt-0.5">{STATUS_ICON[check.status]}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-foreground">
                          {check.title}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {STATUS_LABEL[check.status]}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {check.detail}
                      </p>
                      {check.action && (
                        <p className="mt-1 flex items-start gap-1 text-xs text-foreground">
                          <ChevronRight className="mt-0.5 h-3 w-3 shrink-0" />
                          {check.action}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>

              {result.pages.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Páginas encontradas
                  </p>
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {result.pages.map((page) => (
                      <li key={page.id}>
                        <span className="text-foreground">{page.name}</span>
                        {" — "}
                        {page.instagramUsername
                          ? `@${page.instagramUsername} vinculado`
                          : "sem Instagram vinculado"}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-[11px] text-muted-foreground">
                Verificado em{" "}
                {new Date(result.checkedAt).toLocaleString("pt-BR")}
              </p>
            </>
          )}

          {result && !result.configured && (
            <div className="rounded-md border border-border bg-muted/40 p-4 text-xs leading-relaxed text-muted-foreground">
              <p className="mb-1 font-medium text-foreground">
                Como configurar (só servidor)
              </p>
              <ol className="list-decimal space-y-1 pl-4">
                <li>
                  Crie um app tipo <strong>Business</strong> em developers.facebook.com
                  e adicione o produto <strong>Instagram Graph API</strong>.
                </li>
                <li>
                  Vincule a conta <strong>@aievolui</strong> a uma Página do Facebook
                  (Configurações da Página → Contas vinculadas).
                </li>
                <li>
                  Gere um token de longa duração com{" "}
                  <code>instagram_basic</code>,{" "}
                  <code>instagram_content_publish</code> e{" "}
                  <code>pages_show_list</code>.
                </li>
                <li>
                  Defina no servidor:{" "}
                  <code>INSTAGRAM_ACCESS_TOKEN</code> e{" "}
                  <code>META_APP_SECRET</code> (sem prefixo{" "}
                  <code>NEXT_PUBLIC_</code>).
                </li>
                <li>Volte aqui e clique em “Verificar de novo”.</li>
              </ol>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
