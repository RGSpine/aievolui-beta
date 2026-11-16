import type { Metadata } from "next";

/** Conteúdo de GEO — páginas de intenção (`/guias/*`) e FAQ por audiência. */
export { GEO_LAST_REVIEWED } from "@/lib/seo/geo-content";

export const GEO_GUIDE_META = {
  canais: {
    path: "/guias/assistente-de-saude-com-ia",
    eyebrow: "Assistente de saúde",
    h1: "Assistente de saúde com IA para pacientes e profissionais",
    lead: "A AI.Evolui conecta os dois lados do cuidado: automatiza a burocracia clínica do profissional e organiza o Mapa de Saúde do paciente, inclusive a marcação de consultas.",
    title: "Assistente de saúde com IA: o que é e para quem serve | AI.Evolui",
    description:
      "Assistente de saúde com IA que conecta pacientes e profissionais: automações clínicas, copiloto no consultório, Mapa de Saúde e marcação de consultas.",
    term: {
      name: "Assistente de saúde com IA",
      description:
        "Software que organiza informação de saúde e reduz tarefa manual, com revisão humana. Na AI.Evolui atende profissionais (evolução, agenda, documentos, financeiro) e pacientes (Mapa de Saúde e marcação de consultas).",
    },
    faqs: [
      {
        q: "Assistente de saúde é o mesmo que prontuário eletrônico?",
        a: "Não é a mesma coisa, mas convivem. O prontuário é o registro; o assistente automatiza o preenchimento e a organização desse registro. Na AI.Evolui os dois estão no mesmo lugar, com revisão do profissional antes de salvar.",
      },
      {
        q: "Assistente de saúde com IA pode dar diagnóstico?",
        a: "Não. A AI.Evolui apoia a documentação e a organização. Diagnóstico e conduta continuam com o profissional habilitado.",
      },
      {
        q: "Preciso instalar algo para usar o assistente?",
        a: "Não. Funciona no navegador e pode ser instalado como aplicativo (PWA) no celular e no computador.",
      },
      {
        q: "Quem pode usar a AI.Evolui?",
        a: "Profissionais de saúde de diversas categorias, estudantes e pacientes. O profissional usa o consultório com IA; o paciente usa o Mapa de Saúde.",
      },
    ],
  },
  aderencia: {
    path: "/guias/aderencia-ao-tratamento",
    eyebrow: "Para pacientes",
    h1: "Aderência a saúde e ao tratamento com apoio de IA",
    lead: "Aderência cai quando a orientação se perde entre uma consulta e outra. O assistente de saúde da AI.Evolui reúne consultas, exames e tarefas em um mapa único, em linguagem clara.",
    title: "Aderência ao tratamento: como a IA ajuda o paciente | AI.Evolui",
    description:
      "Como melhorar aderência a saúde com um assistente que reúne consultas, exames e tarefas: Mapa de Saúde, resumo em linguagem clara e lembretes de consulta.",
    term: {
      name: "Aderência ao tratamento",
      description:
        "Constância do paciente em manter consultas, exames e tarefas recomendadas. Na AI.Evolui, aparece como tarefas e histórico reunidos no Mapa de Saúde.",
    },
    faqs: [
      {
        q: "A AI.Evolui lembra o paciente da consulta?",
        a: "Sim. A consulta reservada entra nas tarefas do Mapa de Saúde e a plataforma envia lembrete da consulta agendada.",
      },
      {
        q: "Como o exame vira linguagem simples?",
        a: "Você envia foto ou PDF do laudo e a plataforma organiza um resumo em linguagem clara. O resumo ajuda a conversar com o profissional e não substitui a leitura médica.",
      },
      {
        q: "Consigo acompanhar mais de uma pessoa?",
        a: "Sim. O Mapa de Saúde tem perfis de dependentes, com histórico isolado por perfil.",
      },
      {
        q: "Isso substitui o acompanhamento do profissional?",
        a: "Não. A plataforma organiza e lembra; o acompanhamento clínico é do profissional que atende você.",
      },
    ],
  },
  clinica: {
    path: "/guias/automatizar-documentacao-clinica",
    eyebrow: "Para profissionais",
    h1: "Automatizar a documentação clínica sem perder o controle",
    lead: "Documentação manual consome o intervalo entre consultas. Na AI.Evolui, o áudio vira texto estruturado, a agenda acompanha o dia e o profissional revisa tudo antes de salvar.",
    title: "Como automatizar documentação clínica e agenda | AI.Evolui",
    description:
      "Automatize documentação clínica, evolução por áudio, agenda e financeiro do consultório com IA e revisão humana. Teste grátis de 14 dias.",
    term: {
      name: "Documentação clínica automatizada",
      description:
        "Processo em que o áudio da consulta é transcrito e estruturado em evolução, com revisão e assinatura do profissional. Na AI.Evolui, inclui documentos clínicos e agenda.",
    },
    faqs: [
      {
        q: "O áudio da consulta é obrigatório?",
        a: "Não. A evolução também pode ser escrita por texto; o áudio é um atalho de captura.",
      },
      {
        q: "Preciso avisar o paciente sobre a gravação?",
        a: "Sim. O profissional deve informar e obter autorização de quem está na sala antes de gravar, conforme orientação ética e legal aplicável.",
      },
      {
        q: "A IA pode alterar a evolução depois de salva?",
        a: "Não. Depois de salva, a evolução é o registro do profissional; ajustes seguem o fluxo de edição da plataforma.",
      },
      {
        q: "Quanto tempo de áudio cabe por evolução?",
        a: "Depende do plano: os limites de minutos e de evoluções por mês aparecem em /planos.",
      },
    ],
  },
  profissionais: {
    path: "/guias/encontrar-profissional-de-saude",
    eyebrow: "Para pacientes",
    h1: "Onde encontrar profissional de saúde para marcar consulta",
    lead: "Encontrar um profissional de saúde é a parte mais lenta do cuidado. A vitrine da AI.Evolui mostra profissionais publicados com especialidade e cidade, e a reserva entra direto nas suas tarefas.",
    title: "Onde encontrar profissional de saúde recomendado | AI.Evolui",
    description:
      "Como encontrar profissional de saúde para marcar consulta no Brasil: vitrine com profissão, especialidade e cidade, reserva vinculada ao seu Mapa de Saúde.",
    term: {
      name: "Vitrine de profissionais",
      description:
        "Lista pública de profissionais que publicaram o card na AI.Evolui, com profissão, especialidade, cidade e horários quando disponíveis.",
    },
    faqs: [
      {
        q: "Preciso de conta para ver a vitrine?",
        a: "Não. A vitrine pode ser navegada sem login. A reserva pelo aplicativo pede conta de paciente, gratuita.",
      },
      {
        q: "Como sei se o profissional é habilitado?",
        a: "A plataforma não substitui verificação pública: confira o registro no conselho da categoria (CRO, CRM, CRP, CREFITO, CRN, COREN, CREFON, CRMV ou CREF).",
      },
      {
        q: "O que é horário com desconto de ociosidade?",
        a: "Alguns profissionais publicam horários sem procura com valor reduzido. O desconto aparece na vitrine quando existe.",
      },
      {
        q: "A reserva pode ser feita direto com o profissional?",
        a: "Sim. Você pode reservar pela vitrine ou, se já tem agenda compartilhada, pelo próprio perfil, e o horário entra no seu mapa.",
      },
    ],
  },
} as const;

export type GeoGuideKey = keyof typeof GEO_GUIDE_META;

export function geoGuideMetaMetadata(siteUrl: string, key: GeoGuideKey): Metadata {
  const page = GEO_GUIDE_META[key];
  const url = `${siteUrl}${page.path}`;
  return {
    title: { absolute: page.title },
    description: page.description,
    alternates: { canonical: page.path },
    openGraph: {
      title: page.title,
      description: page.description,
      url,
      type: "article",
    },
    twitter: { title: page.title, description: page.description },
  };
}
