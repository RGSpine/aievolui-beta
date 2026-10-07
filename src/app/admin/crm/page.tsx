"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  HeartPulse,
  Loader2,
  RefreshCw,
  Search,
  TrendingUp,
  Users,
  Wallet,
  Bell,
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  getCrmAccounts,
  getCrmOverview,
  getOpenCrmAlerts,
  refreshAllCrmData,
  type CrmAccountListItem,
  type CrmOverviewStats,
  type CrmRenewalQueueItem,
} from "@/app/actions/crm";
import { formatCentsBrl } from "@/lib/crm/plan-pricing-cents";
import { formatAdminDateTime } from "@/lib/admin-user-activity";
import { CrmWhatsAppButton } from "@/components/admin/CrmWhatsAppButton";
import { cn } from "@/lib/utils";

function churnBadgeClass(risk: string) {
  switch (risk) {
    case "CRITICAL":
      return "border-destructive/30 bg-destructive/15 text-destructive";
    case "HIGH":
      return "border-warning/30 bg-warning/15 text-warning";
    case "MEDIUM":
      return "border-warning/30 bg-warning/15 text-warning";
    default:
      return "border-success/30 bg-success/15 text-success";
  }
}

function healthColor(score: number) {
  if (score >= 70) return "text-success";
  if (score >= 40) return "text-warning";
  return "text-destructive";
}

export default function AdminCrmPage() {
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [stats, setStats] = useState<CrmOverviewStats | null>(null);
  const [renewals, setRenewals] = useState<CrmRenewalQueueItem[]>([]);
  const [accounts, setAccounts] = useState<CrmAccountListItem[]>([]);
  const [alerts, setAlerts] = useState<
    Awaited<ReturnType<typeof getOpenCrmAlerts>>["alerts"]
  >([]);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [churnFilter, setChurnFilter] = useState("");
  const [cancelScheduledOnly, setCancelScheduledOnly] = useState(false);

  const loadData = useCallback(async () => {
    const [overviewRes, accountsRes, alertsRes] = await Promise.all([
      getCrmOverview(),
      getCrmAccounts({
        search: search || undefined,
        stage: stageFilter
          ? (stageFilter as CrmAccountListItem["commercialStage"])
          : undefined,
        churnRisk: churnFilter
          ? (churnFilter as "LOW" | "MEDIUM" | "HIGH" | "CRITICAL")
          : undefined,
        cancelScheduledOnly: cancelScheduledOnly || undefined,
      }),
      getOpenCrmAlerts(),
    ]);

    if (overviewRes.success && overviewRes.stats) {
      setStats(overviewRes.stats);
      setRenewals(overviewRes.renewals ?? []);
    } else if (!overviewRes.success) {
      toast.error(overviewRes.error ?? "Erro ao carregar resumo do CRM");
    }

    if (accountsRes.success && accountsRes.accounts) {
      setAccounts(accountsRes.accounts);
    } else if (!accountsRes.success) {
      toast.error(accountsRes.error ?? "Erro ao listar contas CRM");
    }

    if (alertsRes.success) {
      setAlerts(alertsRes.alerts ?? []);
    }
  }, [search, stageFilter, churnFilter, cancelScheduledOnly]);

  useEffect(() => {
    const run = async () => {
      setIsLoading(true);
      try {
        await loadData();
      } catch {
        toast.error("Erro ao carregar CRM");
      } finally {
        setIsLoading(false);
      }
    };
    void run();
  }, [loadData]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const res = await refreshAllCrmData();
      if (!res.success) {
        toast.error(res.error ?? "Erro ao sincronizar");
        return;
      }
      toast.success(`CRM sincronizado — ${res.synced ?? 0} contas`);
      await loadData();
    } finally {
      setIsRefreshing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Customer Success — Camada B</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Health score, churn, LTV e alertas a partir dos dados do produto
          </p>
        </div>
        <Button
          onClick={handleRefresh}
          disabled={isRefreshing}
          variant="outline"
          className="gap-2"
        >
          {isRefreshing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Sincronizar dados
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Users className="h-4 w-4" /> Contas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{stats?.totalAccounts ?? 0}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {stats?.trialActive ?? 0} em trial/engajamento
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <HeartPulse className="h-4 w-4" /> Health médio
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className={cn("text-3xl font-bold", healthColor(stats?.avgHealthScore ?? 0))}>
              {stats?.avgHealthScore ?? 0}
            </p>
            <p className="text-xs text-muted-foreground mt-1">escala 0–100</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" /> Em risco
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-warning">{stats?.atRiskCount ?? 0}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {stats?.openAlerts ?? 0} alertas abertos
            </p>
          </CardContent>
        </Card>
        <Card
          className={cn(
            "cursor-pointer transition-colors",
            cancelScheduledOnly
              ? "border-destructive/50 bg-destructive/5"
              : "hover:border-destructive/30",
          )}
          onClick={() => setCancelScheduledOnly((v) => !v)}
        >
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <UserX className="h-4 w-4" /> Cancelando
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-destructive">
              {stats?.cancelScheduledCount ?? 0}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {cancelScheduledOnly
                ? "filtro ativo — clique para limpar"
                : "agendados Stripe · clique para filtrar"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Wallet className="h-4 w-4" /> MRR estimado
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              {formatCentsBrl(stats?.estimatedMrrCents ?? 0)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {stats?.paidCustomers ?? 0} pagantes · {stats?.influencerPartners ?? 0} parceiros
              · churn 30d: {stats?.churnedLast30Days ?? 0}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              falha pagto: {stats?.paymentFailedCount ?? 0} · renovações 30d:{" "}
              {stats?.renewalsNext30Days ?? 0}
            </p>
          </CardContent>
        </Card>
      </div>

      {renewals.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Renovações próximos 30 dias</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-64 overflow-y-auto">
            {renewals.map((r) => (
              <div
                key={r.userId}
                className="flex flex-wrap items-center justify-between gap-2 text-sm border-b border-border/60 py-2 last:border-0"
              >
                <div>
                  <p className="font-medium">{r.name ?? r.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {r.planLabel} · {formatCentsBrl(r.mrrCents)}/mês
                    {r.cancelScheduled ? " · cancelando" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {new Date(r.currentPeriodEnd).toLocaleDateString("pt-BR")}
                  </span>
                  <Link href={`/admin/crm/${r.userId}`}>
                    <Button size="sm" variant="ghost">
                      Ver
                    </Button>
                  </Link>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {alerts && alerts.length > 0 && (
        <Card className="border-warning/30">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Bell className="h-5 w-5 text-warning" />
              Alertas prioritários
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 max-h-72 overflow-y-auto">
            {alerts.slice(0, 8).map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-start justify-between gap-2 p-3 rounded-lg bg-muted border border-border"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="outline" className={churnBadgeClass(a.severity)}>
                      {a.severityLabel}
                    </Badge>
                    <span className="font-medium text-sm">{a.title}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {a.userName ?? a.userEmail} · {a.suggestedChannelLabel}
                  </p>
                  {a.suggestedMessage && (
                    <p className="text-xs text-muted-foreground mt-2 italic line-clamp-2">
                      &ldquo;{a.suggestedMessage}&rdquo;
                    </p>
                  )}
                </div>
                <Link href={`/admin/crm/${a.userId}`}>
                  <Button size="sm" variant="ghost">
                    Ver conta
                  </Button>
                </Link>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap gap-3 items-end justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" />
              Contas ({accounts.length})
            </CardTitle>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <input
                  type="search"
                  placeholder="Buscar nome, e-mail..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 pr-3 py-2 text-sm rounded-md border border-border bg-card w-56"
                />
              </div>
              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="text-sm rounded-md border border-border bg-card px-3 py-2"
              >
                <option value="">Todos os estágios</option>
                <option value="TRIAL_ACTIVE">Trial ativo</option>
                <option value="ENGAGED">Engajado</option>
                <option value="OPPORTUNITY">Oportunidade</option>
                <option value="CUSTOMER_PAID">Cliente pago</option>
                <option value="AT_RISK">Em risco</option>
                <option value="CHURNED">Churn</option>
                <option value="INFLUENCER">Influencer</option>
              </select>
              <select
                value={churnFilter}
                onChange={(e) => setChurnFilter(e.target.value)}
                className="text-sm rounded-md border border-border bg-card px-3 py-2"
              >
                <option value="">Todo churn risk</option>
                <option value="CRITICAL">Crítico</option>
                <option value="HIGH">Alto</option>
                <option value="MEDIUM">Médio</option>
                <option value="LOW">Baixo</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="p-2 font-medium">Profissional</th>
                  <th className="p-2 font-medium">Entrada</th>
                  <th className="p-2 font-medium">Evoluções</th>
                  <th className="p-2 font-medium">Último uso</th>
                  <th className="p-2 font-medium">Plano</th>
                  <th className="p-2 font-medium">Estágio</th>
                  <th className="p-2 font-medium">Health</th>
                  <th className="p-2 font-medium">Churn</th>
                  <th className="p-2 font-medium">LTV</th>
                  <th className="p-2 font-medium">Alertas</th>
                  <th className="p-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr
                    key={a.userId}
                    className="border-b border-border/80 hover:bg-muted/50"
                  >
                    <td className="p-2">
                      <div className="font-medium flex flex-wrap items-center gap-1.5">
                        {a.name ?? "—"}
                        {a.cancelScheduled && (
                          <Badge
                            variant="outline"
                            className="border-destructive/40 bg-destructive/10 text-destructive text-[10px]"
                          >
                            Cancelando
                            {a.currentPeriodEnd
                              ? ` até ${new Date(a.currentPeriodEnd).toLocaleDateString("pt-BR")}`
                              : ""}
                          </Badge>
                        )}
                        {a.paymentFailed && (
                          <Badge
                            variant="outline"
                            className="border-destructive/40 bg-destructive/10 text-destructive text-[10px]"
                          >
                            Pagamento falhou
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">{a.email}</div>
                      {a.profession && (
                        <div className="text-xs text-muted-foreground">{a.profession}</div>
                      )}
                    </td>
                    <td className="p-2 text-xs text-muted-foreground whitespace-nowrap">
                      {formatAdminDateTime(a.createdAt)}
                    </td>
                    <td className="p-2 font-medium">{a.totalEvolutions}</td>
                    <td className="p-2 text-xs text-muted-foreground whitespace-nowrap">
                      {formatAdminDateTime(a.lastActiveAt)}
                    </td>
                    <td className="p-2">{a.planLabel}</td>
                    <td className="p-2">
                      <Badge variant="secondary">{a.commercialStageLabel}</Badge>
                    </td>
                    <td className={cn("p-2 font-semibold", healthColor(a.healthScore))}>
                      {a.healthScore}
                    </td>
                    <td className="p-2">
                      <Badge variant="outline" className={churnBadgeClass(a.churnRisk)}>
                        {a.churnRiskLabel}
                      </Badge>
                    </td>
                    <td className="p-2">{a.ltvLabel}</td>
                    <td className="p-2">
                      {a.openAlerts > 0 ? (
                        <Badge className="bg-warning">{a.openAlerts}</Badge>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="p-2">
                      <div className="flex flex-wrap gap-1.5">
                        <CrmWhatsAppButton
                          phone={a.phone}
                          name={a.name}
                          planLabel={a.planLabel}
                          profileId={a.profileId}
                          size="sm"
                          variant="outline"
                          label="WhatsApp"
                        />
                        <Link href={`/admin/crm/${a.userId}`}>
                          <Button size="sm" variant="outline">
                            Detalhe
                          </Button>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {accounts.length === 0 && (
              <p className="text-center py-12 text-muted-foreground">
                Nenhuma conta CRM. Clique em &ldquo;Sincronizar dados&rdquo; para importar usuários.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
