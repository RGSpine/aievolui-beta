"use client";

import type { OfficeFinanceExtractTarget } from "@/lib/office-finance-extract-target";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { FinanceAgentBox } from "@/components/dashboard/finances/FinanceAgentBox";
import { FinanceFormIntakeToolbar } from "@/components/dashboard/finances/FinanceFormIntakeToolbar";
import { PremiumFeatureTeaserCard } from "@/components/premium/PremiumFeatureTeaserCard";
import { financeOutlineBtnClass } from "./finance-outline-btn";
import type { OfficeFinanceExtractionEnvelope } from "@/lib/office-finance-ai-extract";

const ADMIN_INTENT_OPTIONS: Array<{ value: OfficeFinanceExtractTarget; label: string }> = [
  { value: "auto", label: "Deixar a IA decidir" },
  { value: "purchase", label: "Venda ao paciente (consulta ou pacote)" },
  { value: "standalone", label: "Receita ou despesa avulsa" },
];

const MEMBER_INTENT_OPTIONS: Array<{ value: OfficeFinanceExtractTarget; label: string }> = [
  { value: "standalone", label: "Entrada (receita) de paciente" },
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
  financeRole = "ADMIN",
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
  financeRole?: "ADMIN" | "MEMBER";
  onEnvelope: (env: OfficeFinanceExtractionEnvelope) => void;
  onAgentChanged: () => void;
  onPatientCreated: () => void;
}) {
  const isMember = financeRole === "MEMBER";
  const intentOptions = isMember ? MEMBER_INTENT_OPTIONS : ADMIN_INTENT_OPTIONS;

  return (
    <Card className="border-clinical/30 bg-gradient-to-b from-clinical/10 to-card shadow-sm dark:border-clinical/30 dark:from-clinical/15 dark:to-card">
      <CardHeader>
        <CardTitle>
          {isMember
            ? "Registrar entrada com áudio, texto ou comprovante"
            : "Registrar com áudio, texto ou comprovante"}
        </CardTitle>
        <CardDescription>
          {isMember
            ? "Descreva a receita do paciente; a IA preenche o formulário para revisão. Vendas e despesas ficam com o administrador."
            : "Um único ponto de entrada: descreva a venda ou despesa e a IA preenche o formulário abaixo para revisão. Com o assistente Profissional+, pode confirmar e gravar directamente."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label htmlFor="fin-intent">O que pretende registar?</Label>
          <select
            id="fin-intent"
            className="mt-1 flex h-10 w-full max-w-md rounded-md border border-border bg-white px-3 text-sm shadow-sm dark:border-border dark:bg-card"
            value={isMember ? "standalone" : intent}
            onChange={(e) => onIntentChange(e.target.value as OfficeFinanceExtractTarget)}
            disabled={isMember}
          >
            {intentOptions.map((o) => (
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
              financeRole={financeRole}
              onChanged={onAgentChanged}
              onPatientCreated={onPatientCreated}
            />
          </PremiumFeatureTeaserCard>
        ) : (
          <>
            <FinanceFormIntakeToolbar
              target={isMember ? "standalone" : intent}
              allowImageUpload={allowImageUpload}
              maxAudioMinutes={maxAudioMinutes}
              disabled={disabled}
              outlineBtnClass={financeOutlineBtnClass}
              hint={
                allowImageUpload
                  ? "Áudio, PDF, imagem ou foto. Revise o formulário manual antes de guardar."
                  : "Áudio disponível no seu plano. Upgrade Profissional+ para PDF e fotos."
              }
              onEnvelope={onEnvelope}
            />
            <p className="text-xs text-muted-foreground">
              O assistente conversacional (confirmação e gravação directa) está disponível no plano
              Profissional ou superior.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
