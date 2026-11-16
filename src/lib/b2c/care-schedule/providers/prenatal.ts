import type { CareReferenceItem, CareScheduleProvider } from "../types";

/**
 * Linha pré-natal (referência educativa, baseada em consultas e exames
 * usualmente recomendados). Não substitui o protocolo da maternidade.
 */
const ITEMS: CareReferenceItem[] = [
  {
    referenceCode: "prenatal-1tri-consulta",
    kind: "APPOINTMENT",
    title: "1ª consulta de pré-natal",
    description: "Idealmente antes de 12 semanas.",
    ageDaysOffset: 0,
    windowDaysBefore: 0,
    windowDaysAfter: 30,
  },
  {
    referenceCode: "prenatal-1tri-exames",
    kind: "CUSTOM",
    title: "Exames do 1º trimestre",
    description:
      "Tipagem sanguínea, hemograma, glicemia, sorologias (HIV, sífilis, hepatites, toxoplasmose), urina.",
    ageDaysOffset: 21,
    windowDaysBefore: 0,
    windowDaysAfter: 45,
  },
  {
    referenceCode: "prenatal-1tri-usg",
    kind: "CUSTOM",
    title: "Ultrassom do 1º trimestre",
    description: "Entre 11 e 13 semanas + 6 dias, quando indicado.",
    ageDaysOffset: 77,
    windowDaysBefore: 0,
    windowDaysAfter: 21,
  },
  {
    referenceCode: "prenatal-2tri-consulta",
    kind: "APPOINTMENT",
    title: "Consulta do 2º trimestre",
    description: "Retorno com exames.",
    ageDaysOffset: 112,
    windowDaysBefore: 0,
    windowDaysAfter: 30,
  },
  {
    referenceCode: "prenatal-2tri-usg-morfo",
    kind: "CUSTOM",
    title: "Ultrassom morfológico",
    description: "Usualmente entre 20 e 24 semanas.",
    ageDaysOffset: 140,
    windowDaysBefore: 0,
    windowDaysAfter: 28,
  },
  {
    referenceCode: "prenatal-2tri-tto",
    kind: "CUSTOM",
    title: "Teste de tolerância à glicose",
    description: "Entre 24 e 28 semanas.",
    ageDaysOffset: 168,
    windowDaysBefore: 0,
    windowDaysAfter: 28,
  },
  {
    referenceCode: "prenatal-3tri-consulta",
    kind: "APPOINTMENT",
    title: "Consulta do 3º trimestre",
    description: "Avaliação de crescimento e pressão.",
    ageDaysOffset: 210,
    windowDaysBefore: 0,
    windowDaysAfter: 30,
  },
  {
    referenceCode: "prenatal-3tri-sorologias",
    kind: "CUSTOM",
    title: "Sorologias do 3º trimestre",
    description: "Repetição de HIV, sífilis e hepatites conforme protocolo.",
    ageDaysOffset: 224,
    windowDaysBefore: 0,
    windowDaysAfter: 30,
  },
  {
    referenceCode: "prenatal-vacinacao",
    kind: "VACCINE",
    title: "Vacinas da gestação",
    description: "dTpa e influenza conforme calendário e orientação.",
    ageDaysOffset: 196,
    windowDaysBefore: 0,
    windowDaysAfter: 70,
  },
  {
    referenceCode: "prenatal-3tri-strep",
    kind: "CUSTOM",
    title: "Cultura de estreptococo do grupo B",
    description: "Entre 35 e 37 semanas.",
    ageDaysOffset: 245,
    windowDaysBefore: 0,
    windowDaysAfter: 21,
  },
  {
    referenceCode: "prenatal-3tri-consulta-final",
    kind: "APPOINTMENT",
    title: "Consulta de término / plano de parto",
    description: "A partir de 37 semanas.",
    ageDaysOffset: 259,
    windowDaysBefore: 0,
    windowDaysAfter: 28,
  },
];

export const prenatalProvider: CareScheduleProvider = {
  id: "prenatal-brasil",
  label: "Linha pré-natal (referência)",
  appliesTo: ({ lifeStage, hasPregnancy }) =>
    hasPregnancy === true || lifeStage === "pregnancy",
  items: ITEMS,
};
