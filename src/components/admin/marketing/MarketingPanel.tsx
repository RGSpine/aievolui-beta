"use client";

/**
 * Painel do Diretor de Marketing (Fase 0).
 *
 * Duas seções:
 *  1. Pauta — sinais reais de produto + calendário sugerido (determinístico).
 *  2. Pipeline — posts criados, com status e ação de aprovar/rejeitar.
 *
 * Nada aqui publica no Instagram: a publicação é uma fase posterior, atrás de
 * flag de ambiente e com aprovação por WhatsApp.
 */

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  Check,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  approveMarketingPost,
  createMarketingPost,
  getPautaView,
  listMarketingPosts,
  rejectMarketingPost,
  type MarketingPostListItem,
  type PautaView,
} from "@/app/actions/marketing";

const STATUS_LABEL: Record<string, string> = {
  IDEA: "Ideia",
  DRAFT: "Rascunho",
  AWAITING_APPROVAL: "Aguardando",
  APPROVED: "Aprovado",
  REJECTED: "Rejeitado",
  PUBLISHED: "Publicado",
  FAILED: "Falhou",
  CANCELLED: "Cancelado",
};

const STATUS_VARIANT: Record<
  string,
  "default" | "secondary" | "destructive" | "outline"
> = {
  IDEA: "outline",
  DRAFT: "secondary",
  AWAITING_APPROVAL: "default",
  APPROVED: "default",
  REJECTED: "destructive",
  PUBLISHED: "default",
  FAILED: "destructive",
  CANCELLED: "outline",
};

const OBJECTIVE_LABEL: Record<string, string> = {
  AWARENESS: "Topo / educação",
  CONSIDERATION: "Meio / prova social",
  CONVERSION_B2C: "Conversão paciente",
  CONVERSION_PRO: "Conversão profissional",
};

const FORMAT_LABEL: Record<string, string> = {
  SINGLE_IMAGE: "Imagem única",
  CAROUSEL: "Carrossel",
  REEL: "Reel (roteiro)",
  STORY: "Story (roteiro)",
};

function formatDateTime(value: Date | string | null): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MarketingPanel() {
  const [pauta, setPauta] = useState<PautaView | null>(null);
  const [posts, setPosts] = useState<MarketingPostListItem[]>([]);
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [pautaRes, postsRes] = await Promise.all([
        getPautaView(),
        listMarketingPosts(),
      ]);

      if (pautaRes.success) setPauta(pautaRes.data);
      else toast.error(pautaRes.error);

      if (postsRes.success) {
        setPosts(postsRes.data);
        setSchemaMissing(Boolean(postsRes.schemaMissing));
      } else {
        toast.error(postsRes.error);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleCreateFromSlot(slot: {
    plannedFor: Date;
    format: string;
    objective: string;
    topic: string;
  }) {
    setBusyId(slot.topic);
    try {
      const res = await createMarketingPost({
        title: slot.topic,
        format: slot.format as
          | "SINGLE_IMAGE"
          | "CAROUSEL"
          | "REEL"
          | "STORY",
        objective: slot.objective as
          | "AWARENESS"
          | "CONSIDERATION"
          | "CONVERSION_B2C"
          | "CONVERSION_PRO",
        scheduledAt: slot.plannedFor,
      });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Post criado como ideia.");
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleApprove(post: MarketingPostListItem) {
    if (!post.scheduledAt) {
      toast.error("Defina a data de agendamento antes de aprovar.");
      return;
    }
    setBusyId(post.id);
    try {
      const res = await approveMarketingPost({
        postId: post.id,
        scheduledAt: post.scheduledAt,
      });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Post aprovado e agendado.");
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(post: MarketingPostListItem) {
    const reason = window.prompt("Motivo da rejeição (fica registrado):");
    if (!reason || reason.trim().length < 3) return;
    setBusyId(post.id);
    try {
      const res = await rejectMarketingPost({ postId: post.id, reason });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Post rejeitado.");
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {schemaMissing && (
        <div className="flex items-start gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-medium text-foreground">
              Migração de marketing pendente
            </p>
            <p className="text-muted-foreground">
              Rode <code className="rounded bg-muted px-1">npm run db:migrate:deploy</code>{" "}
              para criar as tabelas <code>MarketingPost</code>,{" "}
              <code>MarketingAsset</code> e <code>InstagramConnection</code>.
            </p>
          </div>
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-primary" />
            Pauta do momento
          </CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void refresh()}
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {pauta ? (
            <>
              <ul className="space-y-1.5 text-sm">
                {pauta.signals.map((signal) => (
                  <li key={signal.kind} className="flex gap-2">
                    <span className="text-primary">•</span>
                    <span className="text-muted-foreground">{signal.label}</span>
                  </li>
                ))}
              </ul>

              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Calendário sugerido (4x/semana)
                </p>
                <div className="grid gap-2 md:grid-cols-2">
                  {pauta.suggestedSlots.map((slot) => (
                    <div
                      key={slot.topic}
                      className="rounded-md border border-border p-3 text-sm"
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <CalendarClock className="h-3.5 w-3.5" />
                          {formatDateTime(slot.plannedFor)}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {OBJECTIVE_LABEL[slot.objective] ?? slot.objective}
                        </Badge>
                      </div>
                      <p className="font-medium text-foreground">{slot.topic}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {FORMAT_LABEL[slot.format] ?? slot.format} — {slot.rationale}
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-2 w-full"
                        disabled={busyId === slot.topic || schemaMissing}
                        onClick={() => void handleCreateFromSlot(slot)}
                      >
                        {busyId === slot.topic ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          "Criar ideia"
                        )}
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {loading ? "Lendo sinais de produto…" : "Sem pauta carregada."}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Pipeline ({posts.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {posts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum post criado. Use o calendário sugerido acima para começar.
            </p>
          ) : (
            <div className="space-y-2">
              {posts.map((post) => (
                <div
                  key={post.id}
                  className="flex flex-col gap-2 rounded-md border border-border p-3 md:flex-row md:items-center md:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={STATUS_VARIANT[post.status] ?? "outline"}>
                        {STATUS_LABEL[post.status] ?? post.status}
                      </Badge>
                      <span className="text-sm font-medium text-foreground">
                        {post.title}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {OBJECTIVE_LABEL[post.objective]} ·{" "}
                      {FORMAT_LABEL[post.format]} ·{" "}
                      {formatDateTime(post.scheduledAt)} · {post.assetCount} arte(s)
                    </p>
                    {post.lastError && (
                      <p className="mt-1 text-xs text-destructive">
                        {post.lastError}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 gap-2">
                    <Button
                      size="sm"
                      variant="default"
                      disabled={busyId === post.id}
                      onClick={() => void handleApprove(post)}
                    >
                      {busyId === post.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <>
                          <Check className="mr-1 h-3.5 w-3.5" /> Aprovar
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === post.id}
                      onClick={() => void handleReject(post)}
                    >
                      <X className="mr-1 h-3.5 w-3.5" /> Rejeitar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
