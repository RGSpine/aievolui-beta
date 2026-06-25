"use client";

import { PackageOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { financeOutlineBtnClass } from "./finance-outline-btn";

export type FinanceCatalogServiceRow = {
  id: string;
  name: string;
  description: string | null;
  defaultPriceCents: number;
  active: boolean;
};

export function FinanceCatalogPanel({
  busy,
  services,
  formatBrl,
  onStartEdit,
  onToggleActive,
  onDelete,
  onGoToConfigure,
}: {
  busy: boolean;
  services: FinanceCatalogServiceRow[];
  formatBrl: (cents: number) => string;
  onStartEdit: (svc: FinanceCatalogServiceRow) => void;
  onToggleActive: (svc: FinanceCatalogServiceRow) => void;
  onDelete: (svc: FinanceCatalogServiceRow) => void;
  onGoToConfigure: () => void;
}) {
  const activeCount = services.filter((s) => s.active).length;
  const inactiveCount = services.length - activeCount;

  return (
    <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <PackageOpen className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden />
            Catálogo de serviços
          </CardTitle>
          <CardDescription className="mt-1.5 max-w-2xl">
            Todos os serviços e preços que você cadastrou — usados em vendas, na agenda e como valor
            padrão nas entradas.
          </CardDescription>
        </div>
        <Button type="button" size="sm" onClick={onGoToConfigure} disabled={busy}>
          Adicionar serviço
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {services.length > 0 && (
          <div className="flex flex-wrap gap-2 text-sm text-slate-600 dark:text-slate-400">
            <Badge variant="secondary">{services.length} no total</Badge>
            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              {activeCount} ativo{activeCount === 1 ? "" : "s"}
            </Badge>
            {inactiveCount > 0 && (
              <Badge variant="outline" className="border-slate-300 dark:border-slate-600">
                {inactiveCount} inativo{inactiveCount === 1 ? "" : "s"}
              </Badge>
            )}
          </div>
        )}

        {services.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900/50">
            <PackageOpen
              className="mx-auto mb-3 h-10 w-10 text-slate-400 dark:text-slate-500"
              aria-hidden
            />
            <p className="font-medium text-slate-700 dark:text-slate-200">Nenhum serviço no catálogo</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Cadastre manualmente, por áudio ou enviando o PDF da tabela de preços em Configurar.
            </p>
            <Button type="button" className="mt-4" onClick={onGoToConfigure} disabled={busy}>
              Ir para Configurar
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400">
                  <th className="px-4 py-3 font-medium">Serviço</th>
                  <th className="hidden px-4 py-3 font-medium md:table-cell">Descrição</th>
                  <th className="px-4 py-3 font-medium">Valor padrão</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody>
                {services.map((svc) => (
                  <tr
                    key={svc.id}
                    className={cn(
                      "border-b border-slate-100 last:border-0 dark:border-slate-800",
                      !svc.active && "bg-slate-50/80 dark:bg-slate-900/40",
                    )}
                  >
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                      {svc.name}
                    </td>
                    <td className="hidden max-w-xs truncate px-4 py-3 text-slate-600 dark:text-slate-400 md:table-cell">
                      {svc.description?.trim() || "—"}
                    </td>
                    <td className="px-4 py-3 font-medium text-emerald-700 dark:text-emerald-400">
                      {formatBrl(svc.defaultPriceCents)}
                    </td>
                    <td className="px-4 py-3">
                      {svc.active ? (
                        <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          Ativo
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Inativo</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className={financeOutlineBtnClass}
                          disabled={busy}
                          onClick={() => onStartEdit(svc)}
                        >
                          Editar
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className={financeOutlineBtnClass}
                          disabled={busy}
                          onClick={() => onToggleActive(svc)}
                        >
                          {svc.active ? "Desativar" : "Reativar"}
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 shrink-0 text-red-600 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-500"
                          disabled={busy}
                          onClick={() => onDelete(svc)}
                          aria-label={`Excluir ${svc.name}`}
                          title="Excluir"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {services.some((s) => s.description?.trim()) && (
          <p className="text-xs text-slate-500 dark:text-slate-400 md:hidden">
            Descrições completas aparecem em ecrãs maiores ou ao editar o serviço.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
