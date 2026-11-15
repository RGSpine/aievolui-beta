/** Formatação leve de CPF/CNPJ para inputs do app (espelha a web). */

export function digitsOnly(raw: string, max: number): string {
  return raw.replace(/\D/g, "").slice(0, max);
}

export function formatCpfInput(raw: string): string {
  const d = digitsOnly(raw, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function formatCnpjInput(raw: string): string {
  const d = digitsOnly(raw, 14);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length <= 12) {
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
  }
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

export const FISCAL_REGIME_OPTIONS = [
  { value: "PF_CARNE_LEAO" as const, label: "Pessoa física (Receita Saúde / Carnê-Leão)" },
  { value: "PJ_SIMPLES" as const, label: "Pessoa jurídica — Simples Nacional" },
  { value: "PJ_PRESUMIDO" as const, label: "Pessoa jurídica — Presumido/Real" },
  { value: "UNSPECIFIED" as const, label: "Ainda não sei / configurar depois" },
];

export const CARNE_LEAO_OCCUPATION_OPTIONS = [
  { code: "225", label: "Médico" },
  { code: "226", label: "Odontólogo" },
  { code: "230", label: "Fonoaudiólogo" },
  { code: "231", label: "Fisioterapeuta" },
  { code: "232", label: "Terapeuta ocupacional" },
  { code: "255", label: "Psicólogo" },
] as const;
