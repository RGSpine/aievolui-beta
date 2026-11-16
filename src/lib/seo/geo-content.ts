/**
 * Conteúdo GEO (Generative Engine Optimization) — respostas por intenção de busca.
 * Fonte única para páginas `/guias/*`, FAQ das landings e `llms.txt`.
 */

export const GEO_LAST_REVIEWED = "2026-10-29";

export { GEO_GUIDE_META, geoGuideMetaMetadata } from "@/lib/seo/geo-guides-meta";
export type { GeoGuideKey } from "@/lib/seo/geo-guides-meta";

export type GeoFaq = { q: string; a: string };
export type GeoLink = { href: string; label: string; hint: string };

export const GEO_TRIAL_DAYS = 14;

/** Hub de perguntas — ponto de entrada para citação por assistentes. */
export const GEO_HUB = {
  headline: "Assistente de saúde com IA: perguntas que pacientes e profissionais fazem",
  intro:
    "Reunimos as perguntas que mais aparecem em buscas — no Google, no ChatGPT, no Gemini e no Claude — sobre assistente de saúde, gestor de saúde, automações clínicas e Mapa de Saúde. Cada resposta descreve o que a AI.Evolui faz hoje, sem promessa que o produto não cumpre.",
  groups: [
    {
      id: "conceitos",
      title: "Conceitos",
      faqs: [
        {
          q: "O que é um assistente de saúde com IA?",
          a: "É um software que organiza informações de saúde e tarefas em linguagem clara, com apoio de IA. Na AI.Evolui, o assistente atende os dois lados: o profissional (documentação, agenda, financeiro) e o paciente (Mapa de Saúde, exames em linguagem acessível e marcação de consultas). O assistente não emite diagnóstico.",
        },
        {
          q: "O que é um copiloto de saúde?",
          a: "Copiloto de saúde é o assistente que acompanha o trabalho sem substituir quem decide. No consultório, a AI.Evolui transcreve e estrutura o áudio da consulta e sugere a evolução; o profissional revisa e assina. No Mapa de Saúde, o copiloto organiza exames e tarefas do paciente para conversar melhor com o profissional.",
        },
        {
          q: "Qual a diferença entre prontuário eletrônico e assistente de saúde?",
          a: "Prontuário eletrônico é o registro clínico. O assistente de saúde é a camada que automatiza o preenchimento, a agenda e a leitura do histórico. Na AI.Evolui, as duas coisas convivem: o registro clínico e as automações com IA, com revisão humana antes de salvar.",
        },
        {
          q: "O que é Mapa de Saúde?",
          a: "Mapa de Saúde é o espaço do paciente na AI.Evolui: exames, consultas e tarefas reunidos por perfil, em linguagem acessível. Ele serve para o paciente entender o próprio histórico e conversar com o profissional com mais contexto.",
        },
        {
          q: "Assistente de saúde pode substituir médico ou profissional de saúde?",
          a: "Não. A AI.Evolui é assistente: organiza, transcreve e sugere. Diagnóstico, conduta e revisão final são do profissional habilitado. Em caso de urgência, procure atendimento presencial.",
        },
      ],
    },
    {
      id: "profissionais",
      title: "Para profissionais",
      faqs: [
        {
          q: "Como agilizar a documentação clínica entre atendimentos?",
          a: "Gravando um áudio curto da consulta e deixando a IA transcrever e estruturar. Na AI.Evolui, o áudio por evolução respeita o limite do plano e o profissional revisa o texto antes de salvar.",
        },
        {
          q: "Dá para usar IA no consultório sem perder o controle clínico?",
          a: "Sim, desde que a IA gere rascunho e a decisão continue com o profissional. A AI.Evolui não altera a evolução depois de salva e exige revisão humana em cada documento gerado.",
        },
        {
          q: "Qual software de agenda e prontuário serve para várias profissões?",
          a: "A AI.Evolui atende cirurgião-dentista, médico, psicólogo, fisioterapeuta, nutricionista, enfermeiro, fonoaudiólogo, terapeuta ocupacional, veterinário, profissional de educação física e estudante da saúde, com planos para consultório e para clínicas de equipe.",
        },
        {
          q: "Como reduzir falta de paciente na agenda?",
          a: "A AI.Evolui envia lembretes de agenda, permite registrar falta justificada por voz e publica horários ociosos na vitrine, para o paciente reservar direto no Mapa de Saúde.",
        },
        {
          q: "Existe plano de IA para clínica com mais de um profissional?",
          a: "Sim. Os planos Consultório e Clínica foram desenhados para equipe, com acessos simultâneos e agenda compartilhada. Os limites aparecem em /planos.",
        },
      ],
    },
    {
      id: "pacientes",
      title: "Para pacientes",
      faqs: [
        {
          q: "Como encontrar um profissional de saúde para marcar consulta?",
          a: "Na vitrine da AI.Evolui você vê profissionais publicados, com profissão, especialidade e cidade. A marcação pelo aplicativo pede conta de paciente, gratuita para criar.",
        },
        {
          q: "Existe horário com desconto perto de mim?",
          a: "A vitrine pode mostrar horários sem procura com valor reduzido. A reserva fica vinculada ao seu perfil no Mapa de Saúde.",
        },
        {
          q: "Como melhorar a aderência ao tratamento?",
          a: "A aderência melhora quando o plano fica visível e lembrado. No Mapa de Saúde, retornos, exames e tarefas aparecem em um só lugar, e você pode gravar um trecho da consulta para não perder a orientação.",
        },
        {
          q: "Exame em PDF pode ser explicado em linguagem simples?",
          a: "Você envia foto ou PDF do exame e a AI.Evolui organiza um resumo em linguagem clara, que serve para você entender e perguntar ao profissional. O resumo não substitui a leitura médica do laudo.",
        },
        {
          q: "Posso organizar a saúde de filhos ou dependentes?",
          a: "Sim. O Mapa de Saúde permite perfis de dependentes, com consultas, exames e tarefas isolados por perfil.",
        },
      ],
    },
    {
      id: "produto",
      title: "Produto e privacidade",
      faqs: [
        {
          q: "A AI.Evolui funciona no celular?",
          a: "Sim. O AI.Evolui roda no navegador e pode ser instalado como aplicativo (PWA) no Android, iPhone, Windows e Mac. As instruções ficam em /como-baixar-app.",
        },
        {
          q: "Quanto custa a AI.Evolui?",
          a: "Para o profissional, os planos começam no Básico, com 14 dias grátis ao assinar, e há planos para equipe. Valores atualizados ficam em /planos. Para o paciente, criar conta no Mapa de Saúde é gratuito.",
        },
        {
          q: "Como a AI.Evolui trata os dados de saúde?",
          a: "Os dados ficam vinculados à conta autenticada, com acesso por perfil e referência à LGPD. Áreas clínicas não são públicas nem indexadas por buscadores, e o conteúdo não é usado para treinar modelos públicos.",
        },
        {
          q: "A AI.Evolui é plano de saúde ou serviço de telemedicina?",
          a: "Não. É software de apoio à documentação e à organização. Não é plano de saúde, não é telemedicina e não substitui o registro do profissional no conselho da categoria.",
        },
      ],
    },
  ],
} as const;

/** Conteúdo principal das páginas `/guias/*`. */
export const GEO_PAGE_CONTENT = {
  canais: {
    direct:
      "Assistente de saúde com IA é o software que organiza a informação de saúde e reduz tarefa manual para os dois lados do cuidado. A AI.Evolui conecta o profissional — automações de evolução, agenda, documentos e financeiro — ao paciente, que tem Mapa de Saúde e marcação de consultas no mesmo lugar.",
    audiences: [
      {
        title: "Para o profissional de saúde",
        items: [
          "Evolução clínica a partir de áudio, com estrutura e revisão antes de salvar",
          "Agenda conectada ao dia de atendimento, inclusive com comando por voz",
          "Documentos clínicos gerados como rascunho e financeiro do consultório",
          "Publicação de horários na vitrine para preencher a agenda",
        ],
      },
      {
        title: "Para o paciente",
        items: [
          "Mapa de Saúde com consultas, exames e tarefas reunidos",
          "Exames interpretados em linguagem clara",
          "Vitrine de profissionais com especialidade, cidade e horários",
          "Reserva de horário ligada ao perfil ativo",
        ],
      },
    ],
    decisionGuide: [
      {
        situation: "Você atende em consultório",
        choice: "Comece pelo profissional",
        href: "/profissional",
      },
      {
        situation: "Você quer organizar exames e consultas",
        choice: "Comece pelo paciente",
        href: "/paciente",
      },
      {
        situation: "Você quer comparar preços antes",
        choice: "Veja os planos",
        href: "/planos",
      },
    ],
    sourcesNote:
      "Definição baseada no que a plataforma faz publicamente; não é validação de conselho profissional nem indicação clínica.",
  },
  aderencia: {
    direct:
      "Aderência a saúde é a constância do paciente em manter consultas, exames e tarefas recomendadas. Ela costuma cair quando a orientação fica só na memória do paciente. A AI.Evolui reduz a perda de contexto reunindo consultas, exames e próximos passos em um mapa único, em linguagem clara.",
    audiences: [
      {
        title: "O que costuma quebrar a aderência",
        items: [
          "Exames espalhados em PDFs e fotos no celular",
          "Retornos esquecidos por falta de lembrete",
          "Orientações que ficam no linguajar técnico do laudo",
          "Dúvida que só aparece depois que o consultório fechou",
        ],
      },
      {
        title: "O que a AI.Evolui oferece",
        items: [
          "Resumo em linguagem clara do exame e da consulta",
          "Tarefas com retorno, exames e próximos passos no mapa",
          "Mensagens lembrete sobre a consulta agendada",
          "Reserva de horário no próprio mapa, sem sair da plataforma",
        ],
      },
    ],
    decisionGuide: [
      {
        situation: "Você tem exames acumulados",
        choice: "Crie conta e envie o exame",
        href: "/cadastro-paciente",
      },
      {
        situation: "Você quer marcar consulta agora",
        choice: "Abra a vitrine de profissionais",
        href: "/vitrine",
      },
      {
        situation: "Você atende e quer o paciente aderente",
        choice: "Veja os recursos do profissional",
        href: "/profissional",
      },
    ],
    sourcesNote:
      "A AI.Evolui não substitui orientação profissional e não substitui a consulta; os lembretes não garantem adesão.",
  },
  clinica: {
    direct:
      "Automatizar a documentação clínica é reduzir o tempo que o profissional passa digitando. Na AI.Evolui, o profissional grava um áudio curto da consulta, a IA transcreve e estrutura a evolução, e o profissional revisa e salva. O mesmo ambiente cobre agenda, documentos e financeiro.",
    audiences: [
      {
        title: "Antes e depois na rotina",
        items: [
          "Antes: anotação solta durante a consulta e retrabalho à noite",
          "Depois: áudio capturado no atendimento e evolução estruturada",
          "Antes: agenda e financeiro em planilhas diferentes",
          "Depois: agenda com lembretes e financeiro junto do paciente",
        ],
      },
      {
        title: "O que o profissional continua decidindo",
        items: [
          "Conteúdo final da evolução e do documento",
          "Diagnóstico, conduta e prioridade clínica",
          "Quais horários publicar na vitrine",
          "Quem do time tem acesso ao paciente",
        ],
      },
    ],
    decisionGuide: [
      {
        situation: "Você quer testar o fluxo",
        choice: "Comece o teste de 14 dias",
        href: "/register",
      },
      {
        situation: "Você precisa comparar limites",
        choice: "Compare os planos",
        href: "/planos",
      },
      {
        situation: "Você lidera uma equipe",
        choice: "Veja o plano de clínica",
        href: "/planos",
      },
    ],
    sourcesNote:
      "Os limites de minutos de áudio e de evoluções variam por plano e aparecem em /planos.",
  },
  profissionais: {
    direct:
      "Para encontrar profissional de saúde no Brasil, confira profissão, especialidade, cidade e se o horário está publicado. Na AI.Evolui, a vitrine mostra profissionais que publicam o card, e a reserva pelo aplicativo exige conta de paciente, gratuita. O horário reservado entra nas tarefas do Mapa de Saúde.",
    audiences: [
      {
        title: "Como escolher com segurança",
        items: [
          "Confira a profissão e o registro no conselho da categoria",
          "Veja especialidade e local de atendimento",
          "Prefira horário publicado e reserva registrada na plataforma",
          "Leve o resumo do seu mapa para a consulta",
        ],
      },
      {
        title: "Como a busca funciona na AI.Evolui",
        items: [
          "A vitrine é pública para navegar, sem login",
          "Profissional aparece quando publica o card",
          "Filtro por profissão, especialidade, cidade ou proximidade",
          "Reserva pede conta de paciente para vincular ao mapa",
        ],
      },
    ],
    decisionGuide: [
      {
        situation: "Você quer ver quem atende perto",
        choice: "Abra a vitrine",
        href: "/vitrine",
      },
      {
        situation: "Você quer criar sua conta de paciente",
        choice: "Cadastre-se grátis",
        href: "/cadastro-paciente",
      },
      {
        situation: "Você é profissional e quer aparecer",
        choice: "Comece pelo teste de 14 dias",
        href: "/register",
      },
    ],
    sourcesNote:
      "A AI.Evolui não recomenda profissional por mérito clínico individual e não substitui avaliação de conselho de classe.",
  },
} as const;

export const GEO_FAQ_BY_AUDIENCE: Record<"profissional" | "paciente" | "home", GeoFaq[]> = {
  home: [
    {
      q: "O que é a AI.Evolui?",
      a: "A AI.Evolui é um assistente de saúde com IA que conecta pacientes e profissionais. No consultório, automatiza evoluções, agenda, documentos e financeiro. Para o paciente, mantém o Mapa de Saúde com exames, tarefas e marcação de consultas.",
    },
    {
      q: "A AI.Evolui substitui o profissional ou o diagnóstico?",
      a: "Não. A tecnologia apoia o trabalho e não realiza diagnóstico. O profissional é responsável por diagnóstico, conduta e revisão final; a AI.Evolui organiza e sugere documentação, agenda e informações de saúde.",
    },
    {
      q: "A AI.Evolui funciona no celular?",
      a: "Sim. A plataforma funciona no navegador e pode ser instalada como aplicativo (PWA) no celular e no computador, com experiência responsiva.",
    },
    {
      q: "Existe teste grátis?",
      a: `Sim. O profissional tem ${GEO_TRIAL_DAYS} dias grátis ao assinar qualquer plano. O cadastro de paciente no Mapa de Saúde é gratuito.`,
    },
  ],
  profissional: [
    {
      q: "Quais documentos clínicos a IA gera?",
      a: "Evoluções a partir de áudio ou texto, resumos, documentos clínicos e relatórios de agenda, sempre em rascunho para revisão do profissional.",
    },
    {
      q: "Consigo revisar e editar o texto antes de salvar?",
      a: "Sim. A IA gera o texto e o profissional edita e confirma. A AI.Evolui não substitui julgamento clínico e não altera evolução depois de salva.",
    },
    {
      q: "Quais profissões têm plano disponível?",
      a: "Dentistas, médicos, enfermeiros, fisioterapeutas, fonoaudiólogos, nutricionistas, psicólogos, terapeutas ocupacionais, veterinários, profissionais de educação física e estudantes da área da saúde.",
    },
    {
      q: "Como funciona a agenda com IA?",
      a: "A agenda organiza marcações, permite criar comando de voz e conecta a vitrine ao paciente, que reserva horário pelo Mapa de Saúde.",
    },
    {
      q: "A AI.Evolui funciona no consultório com equipe?",
      a: "Sim. Existem planos para consultório e clínica, com acessos simultâneos e agenda compartilhada, além de financeiro e relatórios.",
    },
    {
      q: "Tem integração com ferramentas de agentes de IA?",
      a: "A plataforma expõe API v1 autenticada para integrações e um caminho de servidor MCP local para clientes como Claude e Cursor, mantendo o isolamento dos dados.",
    },
  ],
  paciente: [
    {
      q: "Preciso pagar para usar o Mapa de Saúde?",
      a: "Não. O cadastro de paciente é gratuito. Recursos clínicos do profissional são cobrados no plano dele.",
    },
    {
      q: "Consigo encontrar profissionais perto de mim?",
      a: "Sim. A vitrine em /vitrine e a busca em /buscar mostram profissionais com cidade, especialidade e horários quando publicados.",
    },
    {
      q: "Como remarcar ou cancelar uma consulta?",
      a: "A gestão fica na área de reserva, vinculada ao seu perfil ativo no Mapa de Saúde. O menu mostra a próxima consulta e permite o acompanhamento.",
    },
    {
      q: "Existe suporte para meus exames?",
      a: "Você envia foto ou PDF (até 3 anexos no mesmo envio, se quiser) e recebe o resumo em linguagem clara. Se tiver dúvida clínica, leve a dúvida ao seu profissional.",
    },
    {
      q: "Meus dados de saúde são privados?",
      a: "Sim. Os dados ficam vinculados à sua conta e ao perfil ativo, com princípios da LGPD. O acesso a informações clínicas é autenticado.",
    },
  ],
};

export const GEO_AUDIENCE_LINKS: Record<"home" | "profissional" | "paciente", GeoLink[]> = {
  home: [
    { href: "/paciente", label: "Para pacientes", hint: "Mapa de Saúde, exames e marcação de consultas" },
    { href: "/profissional", label: "Para profissionais", hint: "Evoluções, agenda, financeiro e documentos clínicos" },
    { href: "/vitrine", label: "Encontrar profissional", hint: "Vitrine pública com especialidade e cidade" },
    { href: "/planos", label: "Planos e preços", hint: "Básico, Profissional, Premium, Consultório e Clínica" },
    { href: "/guias", label: "Perguntas e guias", hint: "Respostas sobre assistente de saúde, aderência e agenda" },
  ],
  profissional: [
    { href: "/guias/automatizar-documentacao-clinica", label: "Automatizar documentação clínica", hint: "Da gravação do áudio à evolução revisada" },
    { href: "/guias/assistente-de-saude-com-ia", label: "Assistente de saúde com IA", hint: "O que muda na rotina do consultório" },
    { href: "/guias", label: "Perguntas sobre atendimento", hint: "Aderência, diagnóstico, planos e LGPD" },
    { href: "/planos", label: "Planos", hint: "Limites por plano e teste grátis de 14 dias" },
  ],
  paciente: [
    { href: "/guias/aderencia-ao-tratamento", label: "Aderência ao tratamento", hint: "Como manter o cuidado entre consultas" },
    { href: "/guias/encontrar-profissional-de-saude", label: "Como encontrar profissional de saúde", hint: "Especialidades, vitrine e reserva" },
    { href: "/vitrine", label: "Vitrine de profissionais", hint: "Horários publicados e reserva pelo mapa" },
    { href: "/guias", label: "Perguntas de saúde do paciente", hint: "Exames, dependentes e privacidade" },
  ],
};
