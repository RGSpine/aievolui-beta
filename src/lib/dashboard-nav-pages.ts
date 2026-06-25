/**
 * Rotas exibidas no menu rápido (ícone ☰) em todas as páginas do dashboard,
 * exceto na raiz `/dashboard` — ver `DashboardSubnavChrome`.
 *
 * A primeira entrada costuma ser o **Dashboard** (`/dashboard`). O botão
 * **Sair** é renderizado à parte no componente do menu.
 *
 * **Ao adicionar uma nova página “tipo card” do dashboard:** inclua aqui um
 * objeto com `href`, `title`, `description` e `icon`. O menu lê sempre este
 * array; não há outra lista a manter sincronizada.
 *
 * Ícones: chaves em `DashboardNavIcon` — mapeadas em `DashboardPagesMenu`.
 */
export type DashboardNavIcon =
  | "layoutDashboard"
  | "mic"
  | "users"
  | "calendar"
  | "wallet"
  | "fileStack"
  | "activity"
  | "user"
  | "message"
  | "bot"
  | "sparkles"
  | "lightbulb";

export type DashboardNavPageDef = {
  href: string;
  title: string;
  description: string;
  icon: DashboardNavIcon;
};

export const DASHBOARD_NAV_PAGES: readonly DashboardNavPageDef[] = [
  {
    href: "/dashboard",
    title: "Dashboard",
    description: "Resumo, atalhos e plano",
    icon: "layoutDashboard",
  },
  {
    href: "/dashboard/new-evolution",
    title: "Nova Evolução",
    description: "Gravação por voz e texto com IA",
    icon: "mic",
  },
  {
    href: "/dashboard/patients",
    title: "Pacientes",
    description: "Lista, fichas e histórico de evoluções",
    icon: "users",
  },
  {
    href: "/dashboard/clinical-chat",
    title: "Chat clínico",
    description: "Converse sobre o caso de cada paciente com IA",
    icon: "bot",
  },
  {
    href: "/dashboard/agenda",
    title: "Agenda Profissional",
    description: "Semana, feriados e marcações manuais",
    icon: "calendar",
  },
  {
    href: "/dashboard/finances",
    title: "Consultório financeiro",
    description: "Serviços, vendas, sessões e caixa",
    icon: "wallet",
  },
  {
    href: "/dashboard/generate-document",
    title: "Gerar documento",
    description: "PDFs clínicos com IA na pasta do paciente",
    icon: "fileStack",
  },
  {
    href: "/dashboard/stats",
    title: "Estatísticas",
    description: "Métricas, metas e relatórios",
    icon: "activity",
  },
  {
    href: "/dashboard/profile",
    title: "Meu perfil",
    description: "Dados cadastrais e logo da clínica",
    icon: "user",
  },
  {
    href: "/dashboard/suporte",
    title: "Suporte & feedback",
    description: "Dúvidas, sugestões e reportes",
    icon: "message",
  },
  {
    href: "/dashboard/planos",
    title: "Planos",
    description: "Assinatura, limites e upgrades",
    icon: "sparkles",
  },
  {
    href: "/dashboard/recording-tips",
    title: "Dicas para a gravação",
    description: "Áudio, ambiente e boas práticas",
    icon: "lightbulb",
  },
];

/** Destaque do item ativo no menu (path exato ou secção dinâmica). */
export function isDashboardNavPageActive(pathname: string, item: DashboardNavPageDef): boolean {
  if (item.href === "/dashboard") {
    return pathname === "/dashboard" || pathname === "/dashboard/";
  }
  if (item.href === "/dashboard/patients") {
    if (pathname === "/dashboard/patients") return true;
    return /^\/dashboard\/patients\/[^/]+$/.test(pathname);
  }
  return pathname === item.href;
}
