/** Constantes públicas de marca e URL — fonte única para metadata e JSON-LD. */
export const SITE_URL = "https://www.aievolui.com.br" as const;

export const SITE_NAME = "AI.Evolui" as const;

/** Tagline pública — título HTML, Open Graph, Twitter e og-image. */
export const SITE_TAGLINE = "Assistente de IA para Profissionais da Saúde" as const;

export const SITE_TITLE = `${SITE_NAME} — ${SITE_TAGLINE}` as const;

export const ORGANIZATION_NAME = "Spine Labs" as const;

export const SITE_DESCRIPTION =
  "Plataforma que automatiza o processo clínico para profissionais de saúde: evoluções, pacientes, agenda, financeiro, documentos clínicos e chat de caso — com IA e conformidade LGPD.";

export const SITE_KEYWORDS = [
  "prontuário eletrônico",
  "evolução clínica",
  "documentação clínica",
  "inteligência artificial saúde",
  "transcrição de consulta",
  "agenda médica",
  "gestão de consultório",
  "assistente financeiro clínica",
  "LGPD saúde",
  "software para profissionais de saúde",
] as const;

export const CONTACT_EMAILS = {
  geral: "contato@aievolui.com.br",
  privacidade: "privacidade@aievolui.com.br",
  suporte: "suporte@aievolui.com.br",
} as const;
