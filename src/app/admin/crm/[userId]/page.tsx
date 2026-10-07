"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Loader2,
  MessageSquare,
  StickyNote,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  addCrmAdminNote,
  addCrmConversationLog,
  addCrmPlanChangeNote,
  addCrmSatisfactionSurvey,
  getCrmAccountDetail,
  updateCrmAlertStatus,
  updateCrmCommercialStage,
  type CrmAccountDetail,
} from "@/app/actions/crm";
import { CrmWhatsAppButton } from "@/components/admin/CrmWhatsAppButton";
import { cn } from "@/lib/utils";

function formatDate(d: Date | string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminCrmAccountPage() {
  const params = useParams();
  const userId = params.userId as string;
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<CrmAccountDetail | null>(null);
  const [noteText, setNoteText] = useState("");
  const [convText, setConvText] = useState("");
  const [convChannel, setConvChannel] = useState("WHATSAPP");
  const [convDirection, setConvDirection] = useState<"INBOUND" | "OUTBOUND">("OUTBOUND");
  const [npsScore, setNpsScore] = useState("8");
  const [npsFeedback, setNpsFeedback] = useState("");
  const [planReason, setPlanReason] = useState("UNKNOWN");
  const [planReasonNote, setPlanReasonNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await getCrmAccountDetail(userId);
    if (!res.success || !res.account) {
      toast.error(res.error ?? "Conta não encontrada");
      return;
    }
    setAccount(res.account);
  }, [userId]);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      await load();
      setLoading(false);
    };
    void run();
  }, [load]);

  if (loading || !account) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  const hb = account.healthBreakdown;
  const openAlertWithMessage = account.alerts.find(
    (a) =>
      (a.status === "OPEN" || a.status === "ACKNOWLEDGED") &&
      a.suggestedMessage,
  );

  return (
    <div className="space-y-6">
      <Link
        href="/admin/crm"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar ao CRM
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">{account.name ?? account.email}</h2>
          <p className="text-muted-foreground">
            {account.profession ?? "Profissão não informada"} · {account.planLabel}
          </p>
          <p className="text-sm text-muted-foreground">{account.email}</p>
          {account.phone && <p className="text-sm text-muted-foreground">{account.phone}</p>}
          {!account.phone && (
            <p className="text-xs text-warning mt-1">
              Sem telefone cadastrado — cadastre o WhatsApp para usar o botão de outreach.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <CrmWhatsAppButton
            phone={account.phone}
            name={account.name}
            planLabel={account.planLabel}
            message={openAlertWithMessage?.suggestedMessage}
            profileId={account.profileId}
            label="Abrir WhatsApp"
          />
          <Badge>{account.commercialStageLabel}</Badge>
          <Badge variant="outline">{account.churnRiskLabel} churn</Badge>
          <Badge variant="secondary">LTV {account.ltvLabel}</Badge>
          {account.cancelScheduled && (
            <Badge
              variant="outline"
              className="border-destructive/40 bg-destructive/10 text-destructive"
            >
              Cancelamento agendado
              {account.currentPeriodEnd
                ? ` · acesso até ${formatDate(account.currentPeriodEnd).split(",")[0]}`
                : ""}
            </Badge>
          )}
          {account.paymentFailed && (
            <Badge
              variant="outline"
              className="border-destructive/40 bg-destructive/10 text-destructive"
            >
              Pagamento falhou
            </Badge>
          )}
        </div>
      </div>

      {account.cancelScheduled && (
        <Card className="border-destructive/40 bg-destructive/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-destructive">
              Follow-up de retenção
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm space-y-1">
            <p>
              Este profissional pediu cancelamento na Stripe e ainda mantém acesso
              {account.currentPeriodEnd
                ? ` até ${formatDate(account.currentPeriodEnd)}`
                : " até o fim do período já pago"}
              .
            </p>
            <p className="text-muted-foreground">
              Use WhatsApp ou e-mail abaixo para entender o motivo e tentar reverter
              antes do churn definitivo.
            </p>
          </CardContent>
        </Card>
      )}

      {account.playbooks.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Playbooks ativos</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {account.playbooks.map((pb) => (
              <div key={pb.id} className="space-y-2">
                <p className="font-medium text-sm">{pb.title}</p>
                <p className="text-xs text-muted-foreground">{pb.goal}</p>
                <ol className="list-decimal list-inside text-sm space-y-1 text-muted-foreground">
                  {pb.steps.map((s) => (
                    <li key={`${pb.id}-${s.day}`}>
                      <span className="font-medium text-foreground">{s.day}</span>
                      {" · "}
                      {s.action}{" "}
                      <span className="text-xs">({s.channel})</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Health Score</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-4xl font-bold">{account.healthScore}</p>
            <ul className="mt-3 text-xs space-y-1 text-muted-foreground">
              <li>Recência: {hb.recency}/30</li>
              <li>Frequência: {hb.frequency}/15</li>
              <li>Tendência MoM: {hb.usageTrend}/20</li>
              <li>Amplitude: {hb.breadth}/15</li>
              <li>Fit plano: {hb.planFit}/10</li>
              <li>Pagamento: {hb.paymentHealth}/10</li>
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Uso</CardTitle>
          </CardHeader>
          <CardContent className="text-sm space-y-1">
            <p>
              {account.evolutionsLast30Days} evoluções (30d) ·{" "}
              {account.evolutionsPrev30Days} (30d anteriores)
            </p>
            <p>{account.patientCount} pacientes</p>
            <p>Cadastro há {account.daysSinceSignup} dias</p>
            <p>Última atividade: {account.daysSinceActive ?? "—"} dias</p>
            <p>Aha moment: {formatDate(account.ahaMomentAt)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Estágio comercial</CardTitle>
          </CardHeader>
          <CardContent>
            <select
              value={account.commercialStage}
              onChange={async (e) => {
                const res = await updateCrmCommercialStage({
                  userId: account.userId,
                  commercialStage: e.target.value as CrmAccountDetail["commercialStage"],
                });
                if (res.success) {
                  toast.success("Estágio atualizado");
                  await load();
                } else toast.error(res.error);
              }}
              className="w-full text-sm rounded-md border px-3 py-2 bg-card"
            >
              <option value="TRIAL_ACTIVE">Trial ativo</option>
              <option value="ENGAGED">Engajado</option>
              <option value="OPPORTUNITY">Oportunidade</option>
              <option value="CUSTOMER_PAID">Cliente pago</option>
              <option value="AT_RISK">Em risco</option>
              <option value="CHURNED">Churn</option>
              <option value="INFLUENCER">Influencer</option>
            </select>
            {account.referredByName && (
              <p className="text-xs text-muted-foreground mt-2">
                Indicado por: {account.referredByName}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Features ativadas</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {account.featureLabels.map((f) => (
              <div
                key={f.key}
                className={cn(
                  "text-sm px-3 py-2 rounded-md border",
                  f.active
                    ? "border-success/40 bg-success/10 text-success"
                    : "border-border text-muted-foreground",
                )}
              >
                {f.label}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <BellIcon /> Alertas ({account.alerts.filter((a) => a.status === "OPEN").length} abertos)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 max-h-96 overflow-y-auto">
            {account.alerts.map((a) => (
              <div key={a.id} className="p-3 rounded-lg border text-sm space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{a.title}</span>
                  <Badge variant="outline">{a.statusLabel}</Badge>
                </div>
                <p className="text-muted-foreground">{a.message}</p>
                {a.suggestedMessage && (
                  <p className="rounded bg-muted p-2 text-xs italic">
                    {a.suggestedChannelLabel}: &ldquo;{a.suggestedMessage}&rdquo;
                  </p>
                )}
                {(a.status === "OPEN" || a.status === "ACKNOWLEDGED") && (
                  <div className="flex flex-wrap gap-2">
                    {a.suggestedMessage && (
                      <CrmWhatsAppButton
                        phone={account.phone}
                        name={account.name}
                        planLabel={account.planLabel}
                        message={a.suggestedMessage}
                        profileId={account.profileId}
                        size="sm"
                        variant="outline"
                        label="WhatsApp com este texto"
                      />
                    )}
                    {a.status === "OPEN" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            await updateCrmAlertStatus({
                              alertId: a.id,
                              status: "ACKNOWLEDGED",
                            });
                            await load();
                          }}
                        >
                          Em andamento
                        </Button>
                        <Button
                          size="sm"
                          onClick={async () => {
                            await updateCrmAlertStatus({
                              alertId: a.id,
                              status: "RESOLVED",
                            });
                            await load();
                          }}
                        >
                          Resolver
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
            {account.alerts.length === 0 && (
              <p className="text-muted-foreground text-sm">Nenhum alerta para esta conta.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Marcos (aha moments)</CardTitle>
          </CardHeader>
          <CardContent className="text-sm space-y-2">
            <p>1ª evolução: {formatDate(account.firstEvolutionAt)}</p>
            <p>1º paciente: {formatDate(account.firstPatientAt)}</p>
            <p>1ª agenda: {formatDate(account.firstAgendaAt)}</p>
            <p>1º financeiro: {formatDate(account.firstFinanceAt)}</p>
            <p>1º chat: {formatDate(account.firstChatAt)}</p>
            <p>1º documento: {formatDate(account.firstDocumentAt)}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Histórico de plano</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-48 overflow-y-auto text-sm">
            {account.planChanges.map((e) => (
              <div key={e.id} className="border-b pb-2">
                <p>
                  {e.fromPlan} → {e.toPlan} · {e.reasonLabel}
                </p>
                {e.reasonNote && <p className="text-muted-foreground">{e.reasonNote}</p>}
                <p className="text-xs text-muted-foreground">{formatDate(e.createdAt)}</p>
              </div>
            ))}
            {account.planChanges.length === 0 && (
              <p className="text-muted-foreground">Sem mudanças registradas.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Star className="h-4 w-4" /> NPS / CSAT
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <select
                value="NPS_D30"
                id="nps-type"
                className="text-sm border rounded px-2 py-1 bg-card"
                disabled
              >
                <option value="NPS_D30">NPS 30 dias</option>
              </select>
              <input
                type="number"
                min={0}
                max={10}
                value={npsScore}
                onChange={(e) => setNpsScore(e.target.value)}
                className="w-16 text-sm border rounded px-2 py-1 bg-card"
              />
            </div>
            <textarea
              value={npsFeedback}
              onChange={(e) => setNpsFeedback(e.target.value)}
              placeholder="Feedback opcional"
              className="w-full text-sm border rounded p-2 min-h-[60px] bg-card"
            />
            <Button
              size="sm"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                const res = await addCrmSatisfactionSurvey({
                  profileId: account.profileId,
                  type: "NPS_D30",
                  score: Number(npsScore),
                  feedback: npsFeedback || undefined,
                });
                setSaving(false);
                if (res.success) {
                  toast.success("NPS registrado");
                  setNpsFeedback("");
                  await load();
                } else toast.error(res.error);
              }}
            >
              Registrar NPS
            </Button>
            <div className="max-h-32 overflow-y-auto text-sm space-y-1">
              {account.satisfactionSurveys.map((s) => (
                <p key={s.id}>
                  {s.typeLabel}: {s.score}/10 — {formatDate(s.createdAt)}
                </p>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <StickyNote className="h-4 w-4" /> Notas internas
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Nota de CS..."
              className="w-full text-sm border rounded p-2 min-h-[80px] bg-card"
            />
            <Button
              size="sm"
              disabled={saving || noteText.length < 3}
              onClick={async () => {
                setSaving(true);
                const res = await addCrmAdminNote({
                  profileId: account.profileId,
                  content: noteText,
                });
                setSaving(false);
                if (res.success) {
                  toast.success("Nota salva");
                  setNoteText("");
                  await load();
                } else toast.error(res.error);
              }}
            >
              Salvar nota
            </Button>
            <div className="max-h-40 overflow-y-auto text-sm space-y-2">
              {account.notes.map((n) => (
                <div key={n.id} className="rounded bg-muted p-2">
                  <p>{n.content}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {n.adminName} · {formatDate(n.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <MessageSquare className="h-4 w-4" /> WhatsApp / conversas
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <select
                value={convChannel}
                onChange={(e) => setConvChannel(e.target.value)}
                className="text-sm border rounded px-2 py-1 bg-card"
              >
                <option value="WHATSAPP">WhatsApp</option>
                <option value="EMAIL">E-mail</option>
                <option value="INSTAGRAM">Instagram</option>
                <option value="PHONE">Telefone</option>
              </select>
              <select
                value={convDirection}
                onChange={(e) =>
                  setConvDirection(e.target.value as "INBOUND" | "OUTBOUND")
                }
                className="text-sm border rounded px-2 py-1 bg-card"
              >
                <option value="OUTBOUND">Enviada</option>
                <option value="INBOUND">Recebida</option>
              </select>
            </div>
            <textarea
              value={convText}
              onChange={(e) => setConvText(e.target.value)}
              placeholder="Registrar mensagem ou resumo da conversa..."
              className="w-full text-sm border rounded p-2 min-h-[80px] bg-card"
            />
            <Button
              size="sm"
              disabled={saving || convText.length < 3}
              onClick={async () => {
                setSaving(true);
                const res = await addCrmConversationLog({
                  profileId: account.profileId,
                  channel: convChannel as "WHATSAPP",
                  direction: convDirection,
                  content: convText,
                });
                setSaving(false);
                if (res.success) {
                  toast.success("Conversa registrada");
                  setConvText("");
                  await load();
                } else toast.error(res.error);
              }}
            >
              Registrar conversa
            </Button>
            <div className="max-h-40 overflow-y-auto text-sm space-y-2">
              {account.conversations.map((c) => (
                <div key={c.id} className="p-2 border rounded">
                  <p className="text-xs text-muted-foreground">
                    {c.channelLabel} · {c.direction === "OUTBOUND" ? "Enviada" : "Recebida"} ·{" "}
                    {formatDate(c.occurredAt)}
                  </p>
                  <p className="mt-1">{c.content}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Motivo upgrade/downgrade (manual)</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 items-end">
          <select
            value={planReason}
            onChange={(e) => setPlanReason(e.target.value)}
            className="text-sm border rounded px-2 py-2 bg-card"
          >
            <option value="UPGRADE_USAGE">Upgrade por uso</option>
            <option value="DOWNGRADE_COST">Downgrade por custo</option>
            <option value="CANCEL_SCHEDULED">Cancelamento agendado</option>
            <option value="CHURN_VOLUNTARY">Cancelamento voluntário</option>
            <option value="CHURN_PAYMENT_FAILED">Falha pagamento</option>
            <option value="UNKNOWN">Outro</option>
          </select>
          <input
            value={planReasonNote}
            onChange={(e) => setPlanReasonNote(e.target.value)}
            placeholder="Descrição..."
            className="flex-1 min-w-[200px] text-sm border rounded px-3 py-2 bg-card"
          />
          <Button
            size="sm"
            disabled={saving || planReasonNote.length < 3}
            onClick={async () => {
              setSaving(true);
              const res = await addCrmPlanChangeNote({
                userId: account.userId,
                reason: planReason as "UNKNOWN",
                reasonNote: planReasonNote,
              });
              setSaving(false);
              if (res.success) {
                toast.success("Motivo registrado");
                setPlanReasonNote("");
                await load();
              } else toast.error(res.error);
            }}
          >
            Salvar
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function BellIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}
