"use client";

/**
 * Painel admin de prova social:
 * 1. Métricas agregadas (anônimas) da plataforma — com método de estimativa.
 * 2. Moderação de depoimentos: aprovar/rejeitar cada um manualmente.
 */

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Check, X, ShieldCheck, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  getAdminSocialProof,
  moderateFeedback,
  type AdminFeedbackItem,
  type AdminSocialProofPayload,
} from "@/app/actions/social-proof";

function formatInt(n: number): string {
  return n.toLocaleString("pt-BR");
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

const STATUS_BADGE: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  PENDING: { label: "Pendente", variant: "secondary" },
  APPROVED: { label: "Aprovado", variant: "default" },
  REJECTED: { label: "Rejeitado", variant: "destructive" },
};

export function SocialProofPanel() {
  const [payload, setPayload] = useState<AdminSocialProofPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await getAdminSocialProof();
    if (result.success) {
      setPayload(result.data);
    } else {
      toast.error(result.error);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const moderate = useCallback(
    async (id: string, decision: "approve" | "reject") => {
      setBusyId(id);
      const result = await moderateFeedback({ id, decision });
      setBusyId(null);
      if (result.success) {
        toast.success(decision === "approve" ? "Depoimento aprovado." : "Depoimento rejeitado.");
        void load();
      } else {
        toast.error(result.error);
      }
    },
    [load],
  );

  if (loading && !payload) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-8">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando métricas…
      </div>
    );
  }

  if (!payload) {
    return (
      <div className="text-sm text-muted-foreground">
        Não foi possível carregar os dados.
      </div>
    );
  }

  const m = payload.metrics;

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className="h-4 w-4 mr-1" /> Atualizar
        </Button>
      </div>

      {/* Métricas agregadas */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Métricas agregadas (anônimas — sem dados de paciente)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Profissionais cadastrados (ativos)</p>
              <p className="text-2xl font-bold">{formatInt(m.professionalsRegistered)}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Ativos nos últimos 30 dias</p>
              <p className="text-2xl font-bold">{formatInt(m.professionalsActiveLast30d)}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Documentos gerados por IA</p>
              <p className="text-2xl font-bold">{formatInt(m.documentsGenerated)}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Minutos de áudio processados</p>
              <p className="text-2xl font-bold">{formatInt(m.audioMinutesProcessed)}</p>
            </div>
          </div>

          <div className="rounded-lg border border-border p-3 text-sm">
            <p className="font-medium">
              Tempo economizado (estimado): {formatInt(m.estimatedMinutesSaved)} min
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {m.timeSavedMethod}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Fórmula: {formatInt(m.documentsGenerated)} documentos × {m.minutesSavedPerDocument} min.
              Calculado em {formatDateTime(m.computedAt)}.
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            Observação: minutos de áudio consideram apenas durações persistidas em jobs
            assíncronos — evoluções síncronas não guardam duração estruturada, então a
            métrica nunca é inflada.
          </p>
        </CardContent>
      </Card>

      {/* Moderação */}
      <div className="flex flex-wrap gap-2 text-sm">
        <Badge variant="secondary">
          <Clock className="h-3 w-3 mr-1" /> {payload.pendingCount} pendentes
        </Badge>
        <Badge variant="default">
          <Check className="h-3 w-3 mr-1" /> {payload.approvedCount} aprovados (com consentimento)
        </Badge>
        <Badge variant="outline">
          {payload.revokedCount} consentimentos revogados
        </Badge>
      </div>

      {payload.feedback.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Nenhum depoimento recebido ainda. O pedido aparece para o profissional
            depois do 5º documento gerado por IA.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {payload.feedback.map((item: AdminFeedbackItem) => {
            const badge = STATUS_BADGE[item.status] ?? { label: item.status, variant: "outline" as const };
            const revoked = Boolean(item.displayConsentRevokedAt);
            const canAppearPublic =
              item.status === "APPROVED" && item.displayConsent && !revoked;
            return (
              <Card key={item.id}>
                <CardContent className="py-4 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-sm">
                        {item.userName ?? "Sem nome"} · {item.userEmail ?? "sem e-mail"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {[item.profession, item.city].filter(Boolean).join(" · ") || "Profissão/cidade não informadas"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="secondary">Nota {item.rating}/10</Badge>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      {item.displayConsent && !revoked ? (
                        <Badge variant="default">Consentimento ✓</Badge>
                      ) : revoked ? (
                        <Badge variant="destructive">Consentimento revogado</Badge>
                      ) : (
                        <Badge variant="outline">Sem consentimento</Badge>
                      )}
                    </div>
                  </div>

                  {item.comment ? (
                    <p className="text-sm text-foreground/90 whitespace-pre-wrap">{item.comment}</p>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">Sem comentário.</p>
                  )}

                  <p className="text-xs text-muted-foreground">
                    Recebido em {formatDateTime(item.createdAt)}
                    {item.displayConsentAt ? ` · consentimento em ${formatDateTime(item.displayConsentAt)}` : ""}
                    {item.approvedAt ? ` · aprovado em ${formatDateTime(item.approvedAt)} por ${item.approvedBy ?? "admin"}` : ""}
                  </p>

                  {!canAppearPublic && !revoked && (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      {!item.displayConsent
                        ? "Sem consentimento de exibição — não aparecerá no site mesmo se aprovado."
                        : item.status !== "APPROVED"
                          ? "Aguardando aprovação para aparecer no site."
                          : ""}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {item.status !== "APPROVED" && (
                      <Button
                        size="sm"
                        onClick={() => void moderate(item.id, "approve")}
                        disabled={busyId === item.id || !item.displayConsent || revoked}
                        title={
                          !item.displayConsent || revoked
                            ? "Sem consentimento ativo — não pode ser aprovado para exibição"
                            : "Aprovar"
                        }
                      >
                        {busyId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5 mr-1" />
                        )}
                        Aprovar
                      </Button>
                    )}
                    {item.status !== "REJECTED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void moderate(item.id, "reject")}
                        disabled={busyId === item.id}
                      >
                        <X className="h-3.5 w-3.5 mr-1" />
                        Rejeitar
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
