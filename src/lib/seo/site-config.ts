/** Constantes públicas de marca e URL — fonte única para metadata e JSON-LD. */
export const SITE_URL = "https://www.aievolui.com.br" as const;

export const SITE_NAME = "AI.Evolui" as const;

/**
 * Tagline pública — título HTML, Open Graph (WhatsApp), Twitter e og-image.
 * Frase de posicionamento: assistente dos dois lados, com a conexão entre eles.
 */
export const SITE_TAGLINE =
  "Assistente de saúde para pacientes e profissionais" as const;

export const SITE_TITLE = `${SITE_NAME} — ${SITE_TAGLINE}` as const;

export const ORGANIZATION_NAME = "Spine Labs" as const;

export const SITE_DESCRIPTION =
  "Copiloto de saúde que conecta profissionais e pacientes: automações clínicas do consultório e Mapa de Saúde com marcação de consultas. Gestor de saúde com IA, em conformidade com a LGPD.";

export const SITE_KEYWORDS = [
  "assistente de saúde",
  "copiloto de saúde",
  "gestor de saúde",
  "automações de saúde",
  "mapa de saúde",
  "marcação de consultas",
  "agenda médica",
  "prontuário eletrônico",
  "evolução clínica",
  "inteligência artificial saúde",
  "app de saúde para pacientes",
  "software para profissionais de saúde",
  "LGPD saúde",
] as const;

export const CONTACT_EMAILS = {
  geral: "contato@aievolui.com.br",
  privacidade: "privacidade@aievolui.com.br",
  suporte: "suporte@aievolui.com.br",
} as const;
