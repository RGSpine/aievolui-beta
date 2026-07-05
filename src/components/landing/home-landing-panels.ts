/** Metadados dos painéis horizontais da landing (onboarding). */
export type HomeLandingPanelDef = {
  id: string;
  label: string;
  /** Exibir no header / dots de navegação principal */
  showInNav: boolean;
};

export const HOME_LANDING_PANELS: readonly HomeLandingPanelDef[] = [
  { id: "inicio", label: "Início", showInNav: false },
  { id: "beneficios", label: "Benefícios", showInNav: false },
  { id: "como-funciona", label: "Como funciona", showInNav: true },
  { id: "antes", label: "Antes", showInNav: false },
  { id: "depois", label: "Com a AI.Evolui", showInNav: false },
  { id: "para-quem", label: "Para quem é", showInNav: true },
  { id: "seguranca", label: "Segurança", showInNav: true },
  { id: "faq", label: "Dúvidas", showInNav: true },
  { id: "cta", label: "Começar", showInNav: false },
] as const;

export const HOME_LANDING_NAV_PANELS = HOME_LANDING_PANELS.filter((p) => p.showInNav);
