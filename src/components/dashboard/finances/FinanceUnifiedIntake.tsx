"use client";

import type { OfficeFinanceExtractTarget } from "@/lib/office-finance-extract-target";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { FinanceAgentBox } from "@/components/dashboard/finances/FinanceAgentBox";
import { FinanceFormIntakeToolbar } from "@/components/dashboard/finances/FinanceFormIntakeToolbar";
import { PremiumFeatureTeaserCard } from "@/components/premium/PremiumFeatureTeaserCard";
import { financeOutlineBtnClass } from "./finance-outline-btn";
import type { OfficeFinanceExtractionEnvelope } from "@/lib/office-finance-ai-extract";

const INTENT_OPTIONS: Array<{ value: OfficeFinanceExtractTarget; label: string }> = [
  { value: "auto", label: "Deixar a IA decidir" },
  { value: "purchase", label: "Venda ao paciente (consulta ou pacote)" },
  { value: "standalone", label: "Receita ou despesa avulsa" },
];

export function FinanceUnifiedIntake({
  intent,
  onIntentChange,
  allowImageUpload,
  maxAudioMinutes,
  canUseFinanceAssistant,
  disabled,
  patients,
  services,
  onEnvelope,
  onAgentChanged,
  onPatientCreated,
}: {
  intent: OfficeFinanceExtractTarget;
  onIntentChange: (v: OfficeFinanceExtractTarget) => void;
  allowImageUpload: boolean;
  maxAudioMinutes: number;
  canUseFinanceAssistant: boolean;
  disabled?: boolean;
  patients: Array<{ id: string; name: string }>;
  services: Array<{ id: string; name: string; defaultPriceCents: number; active: boolean }>;
  onEnvelope: (env: OfficeFinanceExtractionEnvelope) => void;
  onAgentChanged: () => void;
  onPatientCreated: () => void;
}) {
  return (
    <Card className="border-indigo-200/80 bg-gradient-to-b from-indigo-50/80 to-white shadow-sm dark:border-indigo-500/30 dark:from-indigo-950/40 dark:to-slate-900">
      <CardHeader>
        <CardTitle>Registrar com áudio, texto ou comprovante</CardTitle>
        <CardDescription>
          Um único ponto de entrada: descreva a venda ou despesa e a IA preenche o formulário abaixo
          para revisão. Com o assistente STARTER+, pode confirmar e gravar directamente.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label htmlFor="fin-intent">O que pretende registar?</Label>
          <select
            id="fin-intent"
            className="mt-1 flex h-10 w-full max-w-md rounded-md border border-slate-200 bg-white px-3 text-sm shadow-sm dark:border-slate-700 dark:bg-slate-900"
            value={intent}
            onChange={(e) => onIntentChange(e.target.value as OfficeFinanceExtractTarget)}
          >
            {INTENT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>

        {canUseFinanceAssistant ? (
          <PremiumFeatureTeaserCard featureId="finance-assistant" allowed={canUseFinanceAssistant}>
            <FinanceAgentBox
              patients={patients}
              services={services}
              allowImageUpload={allowImageUpload}
              maxAudioMinutes={maxAudioMinutes}
              onChanged={onAgentChanged}
              onPatientCreated={onPatientCreated}
            />
          </PremiumFeatureTeaserCard>
        ) : (
          <>
            <FinanceFormIntakeToolbar
              target={intent}
              allowImageUpload={allowImageUpload}
              maxAudioMinutes={maxAudioMinutes}
              disabled={disabled}
              outlineBtnClass={financeOutlineBtnClass}
              hint={
                allowImageUpload
                  ? "Áudio, PDF, imagem ou foto. Revise o formulário manual antes de guardar."
                  : "Áudio disponível no seu plano. Upgrade STARTER+ para PDF e fotos."
              }
              onEnvelope={onEnvelope}
            />
            <p className="text-xs text-slate-500">
              O assistente conversacional (confirmação e gravação directa) está disponível no plano
              STARTER ou superior.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
