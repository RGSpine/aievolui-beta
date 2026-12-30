"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  listHealthAuditLog,
  type HealthAuditLogRow,
} from "@/app/actions/admin-audit";

const ACTION_OPTIONS = [
  "",
  "DATA_EXPORT",
  "PROFILE_DELETE",
  "ACCOUNT_DELETE",
  "CONSENT_GRANT",
  "CONSENT_REVOKE",
  "SHARE_PROFESSIONAL",
  "CHAT_CLEAR",
] as const;

function actionLabel(action: string): string {
  switch (action) {
    case "DATA_EXPORT":
      return "Exportação de dados";
    case "PROFILE_DELETE":
      return "Exclusão de perfil";
    case "ACCOUNT_DELETE":
      return "Exclusão de conta";
    case "CONSENT_GRANT":
      return "Consentimento concedido";
    case "CONSENT_REVOKE":
      return "Consentimento revogado";
    case "SHARE_PROFESSIONAL":
      return "Compartilhamento com profissional";
    case "CHAT_CLEAR":
      return "Chat limpo";
    default:
      return action;
  }
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export default function AdminAuditoriaPage() {
  const [rows, setRows] = useState<HealthAuditLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [action, setAction] = useState("");
  const [patientId, setPatientId] = useState("");
  const [onlyFailures, setOnlyFailures] = useState(false);
  const pageSize = 50;

  const load = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      try {
        const res = await listHealthAuditLog({
          action: action || undefined,
          patientId: patientId.trim() || undefined,
          onlyFailures: onlyFailures || undefined,
          page: targetPage,
          pageSize,
        });
        if (!res.success) {
          toast.error(res.error);
          return;
        }
        setRows(res.rows);
        setTotal(res.total);
        setPage(res.page);
      } catch {
        toast.error("Não foi possível carregar a trilha de auditoria.");
      } finally {
        setLoading(false);
      }
    },
    [action, patientId, onlyFailures],
  );

  useEffect(() => {
    void load(1);
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <ScrollText className="h-6 w-6 text-primary" />
        <div>
          <h2 className="text-xl font-semibold text-foreground">
            Trilha de auditoria — dados de saúde (LGPD)
          </h2>
          <p className="text-sm text-muted-foreground">
            Registro das ações do titular (art. 37). Apenas metadados — sem
            conteúdo clínico.
          </p>
        </div>
      </div>

      <Card className="bg-card border-border">
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="audit-action">Ação</Label>
            <select
              id="audit-action"
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
              value={action}
              onChange={(event) => setAction(event.target.value)}
            >
              {ACTION_OPTIONS.map((opt) => (
                <option key={opt || "all"} value={opt}>
                  {opt ? actionLabel(opt) : "Todas"}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="audit-patient">ID do paciente</Label>
            <Input
              id="audit-patient"
              value={patientId}
              onChange={(event) => setPatientId(event.target.value)}
              placeholder="patient_id (opcional)"
            />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={onlyFailures}
                onChange={(event) => setOnlyFailures(event.target.checked)}
              />
              Só tentativas negadas
            </label>
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              variant="outline"
              className="min-h-10"
              disabled={loading}
              onClick={() => void load(1)}
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden />
              )}
              Atualizar
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="bg-card border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            {total} registro{total === 1 ? "" : "s"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading && rows.length === 0 ? (
            <div className="flex items-center justify-center py-10 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
            </div>
          ) : rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Nenhum registro encontrado.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className="py-2 pr-3">Quando</th>
                    <th className="py-2 pr-3">Ação</th>
                    <th className="py-2 pr-3">Resultado</th>
                    <th className="py-2 pr-3">Paciente</th>
                    <th className="py-2 pr-3">Perfil</th>
                    <th className="py-2">Detalhes</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-b border-border/60 align-top">
                      <td className="whitespace-nowrap py-2 pr-3 text-muted-foreground">
                        {formatDateTime(row.createdAt)}
                      </td>
                      <td className="py-2 pr-3 text-foreground">
                        {actionLabel(row.action)}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge
                          variant={row.success ? "secondary" : "destructive"}
                          className={
                            row.success
                              ? "border border-success/40 bg-success/15 text-success"
                              : "border border-destructive/40 bg-destructive/15 text-destructive"
                          }
                        >
                          {row.success ? "OK" : "Negado"}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3 font-mono text-xs text-muted-foreground">
                        {row.patientId}
                      </td>
                      <td className="py-2 pr-3 font-mono text-xs text-muted-foreground">
                        {row.healthProfileId ?? "—"}
                      </td>
                      <td className="py-2 text-xs text-muted-foreground">
                        {row.reason ? (
                          <span className="block text-destructive">{row.reason}</span>
                        ) : null}
                        {row.metadata ? (
                          <code className="block break-all">
                            {JSON.stringify(row.metadata)}
                          </code>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 ? (
            <div className="mt-4 flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Página {page} de {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loading || page <= 1}
                  onClick={() => void load(page - 1)}
                >
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loading || page >= totalPages}
                  onClick={() => void load(page + 1)}
                >
                  Próxima
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
