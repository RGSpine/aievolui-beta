"use client";

import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getMyFiscalProfile, updateMyFiscalProfile } from "@/app/actions/fiscal-profile";
import {
  CARNE_LEAO_OCCUPATION_OPTIONS,
  resolveCarneLeaoOccupationCode,
} from "@/lib/fiscal/carne-leao-occupation";
import { formatCnpjInput, formatCpfInput } from "@/lib/fiscal/validation";
import type { FiscalRegime } from "@prisma/client";

interface ProfileFiscalSectionProps {
  profession: string | null;
}

export function ProfileFiscalSection({ profession }: ProfileFiscalSectionProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [regime, setRegime] = useState<FiscalRegime>("UNSPECIFIED");
  const [cpf, setCpf] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [occupationCode, setOccupationCode] = useState("");
  const [cpfMasked, setCpfMasked] = useState("—");

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        const res = await getMyFiscalProfile();
        if (!res.success || !res.data) return;
        setRegime(res.data.fiscalRegime);
        setCpfMasked(res.data.professionalCpfMasked);
        setOccupationCode(
          res.data.carneLeaoOccupationCode ??
            resolveCarneLeaoOccupationCode(profession, null) ??
            "",
        );
      } finally {
        setLoading(false);
      }
    })();
  }, [profession]);

  useEffect(() => {
    if (regime === "PF_CARNE_LEAO" && !occupationCode) {
      const auto = resolveCarneLeaoOccupationCode(profession, null);
      if (auto) setOccupationCode(auto);
    }
  }, [regime, profession, occupationCode]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await updateMyFiscalProfile({
        fiscalRegime: regime,
        professionalCpf: cpf,
        professionalCnpj: cnpj,
        carneLeaoOccupationCode: occupationCode,
      });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Dados fiscais guardados.");
      setCpf("");
      setCnpj("");
      const refreshed = await getMyFiscalProfile();
      if (refreshed.success && refreshed.data) {
        setCpfMasked(refreshed.data.professionalCpfMasked);
      }
    } finally {
      setSaving(false);
    }
  }

  const isPj = regime === "PJ_SIMPLES" || regime === "PJ_PRESUMIDO";

  return (
    <Card className="mb-8 border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <CardHeader>
        <CardTitle className="text-slate-900 dark:text-slate-100">Dados fiscais</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> A carregar…
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              O AI.Evolui prepara exportação para Receita Saúde (PF) ou NFS-e (PJ).{" "}
              <strong>Não substitui contador</strong> nem emite documento fiscal automaticamente nesta versão.
            </p>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Regime tributário
              </legend>
              {(
                [
                  ["PF_CARNE_LEAO", "Pessoa física (Receita Saúde / Carnê-Leão)"],
                  ["PJ_SIMPLES", "Pessoa jurídica — Simples Nacional"],
                  ["PJ_PRESUMIDO", "Pessoa jurídica — Presumido/Real"],
                  ["UNSPECIFIED", "Ainda não sei / configurar depois"],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="fiscalRegime"
                    value={value}
                    checked={regime === value}
                    onChange={() => setRegime(value)}
                  />
                  {label}
                </label>
              ))}
            </fieldset>

            {regime === "PF_CARNE_LEAO" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="fiscal-cpf">CPF profissional</Label>
                  <Input
                    id="fiscal-cpf"
                    inputMode="numeric"
                    placeholder={cpfMasked !== "—" ? `Atual: ${cpfMasked}` : "000.000.000-00"}
                    value={cpf}
                    onChange={(e) => setCpf(formatCpfInput(e.target.value))}
                    autoComplete="off"
                  />
                  <p className="text-xs text-slate-500">Mesmo CPF usado no Carnê-Leão Web.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="fiscal-occ">Código ocupação Carnê-Leão</Label>
                  <select
                    id="fiscal-occ"
                    className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                    value={occupationCode}
                    onChange={(e) => setOccupationCode(e.target.value)}
                  >
                    <option value="">Selecione…</option>
                    {CARNE_LEAO_OCCUPATION_OPTIONS.map((o) => (
                      <option key={o.code} value={o.code}>
                        {o.code} — {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {isPj && (
              <div className="space-y-2">
                <Label htmlFor="fiscal-cnpj">CNPJ do consultório</Label>
                <Input
                  id="fiscal-cnpj"
                  inputMode="numeric"
                  placeholder="00.000.000/0000-00"
                  value={cnpj}
                  onChange={(e) => setCnpj(formatCnpjInput(e.target.value))}
                  autoComplete="off"
                />
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  Emissão automática de NFS-e — em breve (Fase 1). Por agora use a pré-visualização no financeiro.
                </p>
              </div>
            )}

            <Button type="submit" disabled={saving} className="gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar dados fiscais
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
