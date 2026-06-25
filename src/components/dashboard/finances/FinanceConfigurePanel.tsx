"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FinanceFormIntakeToolbar } from "@/components/dashboard/finances/FinanceFormIntakeToolbar";
import { RecurringExpensesPanel } from "@/components/dashboard/finances/RecurringExpensesPanel";
import { financeOutlineBtnClass } from "./finance-outline-btn";
import type { OfficeFinanceExtractionEnvelope } from "@/lib/office-finance-ai-extract";

export function FinanceConfigurePanel({
  busy,
  financePlan,
  svcName,
  svcDesc,
  svcPriceRaw,
  editingSvcId,
  onSvcName,
  onSvcDesc,
  onSvcPriceRaw,
  onSaveService,
  onCancelEditSvc,
  onCatalogEnvelope,
  onRecurringChanged,
}: {
  busy: boolean;
  financePlan: {
    maxAudioMinutes: number;
    officeFinanceAllowsImageUpload: boolean;
  } | null;
  svcName: string;
  svcDesc: string;
  svcPriceRaw: string;
  editingSvcId: string | null;
  onSvcName: (v: string) => void;
  onSvcDesc: (v: string) => void;
  onSvcPriceRaw: (v: string) => void;
  onSaveService: (e: React.FormEvent) => void;
  onCancelEditSvc: () => void;
  onCatalogEnvelope: (env: OfficeFinanceExtractionEnvelope) => void;
  onRecurringChanged: () => void;
}) {
  return (
    <div className="space-y-6">
      <Card className="border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <CardHeader>
          <CardTitle>Serviços e preços</CardTitle>
          <CardDescription>
            Cadastre serviços e preços por escrito, áudio ou PDF. Veja tudo o que já salvou na aba
            Catálogo.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {financePlan && (
            <FinanceFormIntakeToolbar
              target="catalog"
              allowImageUpload={financePlan.officeFinanceAllowsImageUpload}
              maxAudioMinutes={financePlan.maxAudioMinutes}
              disabled={busy}
              outlineBtnClass={financeOutlineBtnClass}
              hint="Envie PDF da tabela de preços ou descreva o serviço em áudio. Os serviços extraídos são salvos automaticamente na aba Catálogo."
              onEnvelope={onCatalogEnvelope}
            />
          )}
          <form onSubmit={onSaveService} className="space-y-3">
            <div>
              <Label htmlFor="svc-name">Nome do serviço</Label>
              <Input id="svc-name" value={svcName} onChange={(e) => onSvcName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="svc-price">Valor padrão (R$)</Label>
              <Input
                id="svc-price"
                inputMode="decimal"
                placeholder="250,00"
                value={svcPriceRaw}
                onChange={(e) => onSvcPriceRaw(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="svc-desc">Descrição (opcional)</Label>
              <Textarea id="svc-desc" value={svcDesc} onChange={(e) => onSvcDesc(e.target.value)} rows={3} />
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={busy}>
                {editingSvcId ? "Salvar alterações" : "Adicionar ao catálogo"}
              </Button>
              {editingSvcId && (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-slate-700 dark:text-slate-200"
                  onClick={onCancelEditSvc}
                >
                  Cancelar edição
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <RecurringExpensesPanel
        allowImageUpload={financePlan?.officeFinanceAllowsImageUpload ?? false}
        maxAudioMinutes={financePlan?.maxAudioMinutes ?? 120}
        outlineBtnClass={financeOutlineBtnClass}
        onChanged={onRecurringChanged}
      />
    </div>
  );
}
