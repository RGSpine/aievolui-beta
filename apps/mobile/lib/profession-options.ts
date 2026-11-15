/** Espelho de `src/lib/profession-options.ts` para o app nativo. */
export const professionOptions = [
  { label: "Cirurgião-Dentista", value: "Cirurgiao-Dentista", council: "CRO" },
  { label: "Enfermeiro", value: "Enfermeiro", council: "COREN" },
  { label: "Estudante", value: "Estudante", council: "Acadêmico" },
  { label: "Fisioterapeuta", value: "Fisioterapeuta", council: "CREFITO" },
  { label: "Fonoaudiólogo", value: "Fonoaudiologo", council: "CREFON" },
  { label: "Médico", value: "Medico", council: "CRM" },
  { label: "Nutricionista", value: "Nutricionista", council: "CRN" },
  { label: "Profissional de Educação Física", value: "Educacao-Fisica", council: "CREF" },
  { label: "Psicólogo", value: "Psicologo", council: "CRP" },
  { label: "Terapeuta Ocupacional", value: "Terapeuta-Ocupacional", council: "CREFITO" },
  { label: "Veterinário", value: "Veterinario", council: "CRMV" },
] as const;

export type ProfessionValue = (typeof professionOptions)[number]["value"];
