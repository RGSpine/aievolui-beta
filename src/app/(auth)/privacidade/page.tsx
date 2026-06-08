"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <Link
            href="/"
            className="flex items-center gap-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors mb-6"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar ao início
          </Link>

          <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">
            Política de Privacidade
          </h1>
          <p className="text-slate-600 dark:text-slate-400">
            AI.Evolui — <span className="font-medium">www.aievolui.com.br</span>
          </p>
          <p className="text-slate-600 dark:text-slate-400 mt-1">
            Última atualização: 28 de maio de 2026
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-500 mt-3">
            Documento complementar aos{" "}
            <Link href="/terms" className="text-blue-500 hover:underline">
              Termos de Uso
            </Link>
            .
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-6 md:p-8 space-y-6 text-slate-700 dark:text-slate-300">
          <section>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-3">
              1. Quem somos e escopo
            </h2>
            <p className="mb-3">
              A <strong>AI.Evolui</strong> (&quot;Plataforma&quot;, &quot;nós&quot;) é um software como serviço (SaaS)
              para profissionais de saúde, disponível em{" "}
              <strong>https://www.aievolui.com.br</strong>, operado por Spine Labs / AI Evolui.
            </p>
            <p>
              Esta Política descreve como tratamos <strong>dados pessoais</strong> de profissionais de saúde
              (usuários da conta) e, de forma indireta, dados inseridos por esses profissionais sobre seus pacientes.
              O profissional permanece controlador dos dados clínicos de pacientes perante a LGPD.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-3">
              2. Dados que coletamos
            </h2>
            <ul className="list-disc list-inside space-y-2 ml-2">
              <li>
                <strong>Cadastro e conta:</strong> nome, e-mail, telefone, profissão, conselho profissional,
                endereço de atendimento, credenciais de acesso (via Supabase Auth).
              </li>
              <li>
                <strong>Uso da plataforma:</strong> evoluções clínicas, áudios, documentos, agenda de consultas,
                dados financeiros do consultório, metadados de uso e logs de segurança.
              </li>
              <li>
                <strong>Pagamentos:</strong> dados processados pela Stripe (não armazenamos números completos de cartão).
              </li>
              <li>
                <strong>Integração Google (opcional):</strong> tokens OAuth e identificadores de eventos/arquivos,
                conforme a seção 8.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-3">
              3. Finalidades e bases legais (LGPD)
            </h2>
            <ul className="list-disc list-inside space-y-2 ml-2">
              <li>Prestação do contrato e funcionalidades solicitadas pelo profissional (Art. 7º, V).</li>
              <li>Autenticação, segurança e prevenção a fraudes (Art. 7º, IX).</li>
              <li>Comunicações sobre o serviço e, com consentimento, marketing (Art. 7º, I).</li>
              <li>Integrações opcionais autorizadas pelo profissional, como Google Agenda/Drive (Art. 7º, I).</li>
              <li>Cumprimento de obrigações legais (Art. 7º, II).</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-3">
              4. Dados de pacientes
            </h2>
            <p className="mb-3">
              Dados clínicos de pacientes são inseridos pelo profissional. A AI.Evolui atua predominantemente como{" "}
              <strong>operadora</strong> nesse tratamento, limitando-se a processar e armazenar conforme instruções
              do profissional e contrato.
            </p>
            <ul className="list-disc list-inside space-y-2 ml-2">
              <li>Não comercializamos dados clínicos de pacientes.</li>
              <li>Não compartilhamos conteúdo clínico identificável com terceiros para marketing.</li>
              <li>
                Administradores acessam apenas estatísticas agregadas quando aplicável, não o prontuário individual.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-3">
              5. Compartilhamento com subprocessadores
            </h2>
            <p className="mb-3">Utilizamos provedores essenciais, entre outros:</p>
            <ul className="list-disc list-inside space-y-2 ml-2">
              <li>Supabase (autenticação e armazenamento)</li>
              <li>PostgreSQL hospedado (dados da aplicação)</li>
              <li>Stripe (pagamentos)</li>
              <li>Google (Gemini — processamento de IA, conforme funcionalidades usadas)</li>
              <li>Google (OAuth — Agenda e Drive, somente se o profissional conectar)</li>
              <li>Vercel (hospedagem)</li>
            </ul>
            <p className="mt-3 text-sm">
              Contratos e medidas de segurança são adotados conforme natureza sensível dos dados tratados.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-3">
              6. Segurança
            </h2>
            <ul className="list-disc list-inside space-y-2 ml-2">
              <li>Criptografia em trânsito (HTTPS/TLS)</li>
              <li>Controle de acesso autenticado e segregação por profissional</li>
              <li>Segredos de API apenas no servidor (sem exposição no navegador)</li>
              <li>Rate limiting em rotas sensíveis e validação de entrada</li>
              <li>Tokens OAuth Google armazenados no banco de dados do servidor, não no cliente</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-3">
              7. Retenção e exclusão
            </h2>
            <p className="mb-3">
              Mantemos dados enquanto a conta estiver ativa e conforme obrigações legais. O profissional pode solicitar
              exclusão da conta; tokens Google são revogáveis a qualquer momento pelo próprio usuário na conta Google.
            </p>
          </section>

          <section id="integracao-google">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-3">
              8. Integração Google (opcional) — Agenda e Drive
            </h2>
            <p className="mb-3">
              A ligação à conta Google é <strong>voluntária</strong>, iniciada pelo profissional em{" "}
              <strong>Agenda → Conectar Google</strong>. Sem essa ação, não acessamos Google Calendar nem Google Drive.
            </p>

            <h3 className="text-lg font-medium text-slate-900 dark:text-white mt-4 mb-2">
              8.1 Escopos OAuth solicitados
            </h3>
            <ul className="list-disc list-inside space-y-2 ml-2 mb-4">
              <li>
                <code className="text-sm bg-slate-100 dark:bg-slate-800 px-1 rounded">openid</code>,{" "}
                <code className="text-sm bg-slate-100 dark:bg-slate-800 px-1 rounded">email</code>,{" "}
                <code className="text-sm bg-slate-100 dark:bg-slate-800 px-1 rounded">profile</code> — identificar a
                conta Google ligada ao profissional.
              </li>
              <li>
                <code className="text-sm bg-slate-100 dark:bg-slate-800 px-1 rounded">
                  https://www.googleapis.com/auth/calendar.events
                </code>{" "}
                — sincronizar <strong>marcações de consulta</strong> entre a agenda da AI.Evolui e o calendário
                principal (<em>primary</em>) do Google Agenda do profissional.
              </li>
              <li>
                <code className="text-sm bg-slate-100 dark:bg-slate-800 px-1 rounded">
                  https://www.googleapis.com/auth/drive.file
                </code>{" "}
                — criar e gerenciar <strong>apenas arquivos</strong> que a aplicação gera ou envia para o Google Drive
                do profissional (PDFs clínicos na pasta &quot;EvoluAI&quot;). Não acessamos arquivos preexistentes
                fora desse fluxo.
              </li>
            </ul>

            <h3 className="text-lg font-medium text-slate-900 dark:text-white mt-4 mb-2">
              8.2 Google Calendar — o que fazemos
            </h3>
            <ul className="list-disc list-inside space-y-2 ml-2 mb-4">
              <li>
                <strong>Enviar para o Google:</strong> ao criar, editar ou cancelar uma marcação na AI.Evolui, podemos
                criar, atualizar ou remover o evento correspondente no Google Agenda do profissional.
              </li>
              <li>
                <strong>Dados no evento:</strong> título (ex.: &quot;Consulta — [nome do paciente]&quot; ou título
                definido pelo profissional), data/hora de início e fim, fuso horário, descrição genérica
                &quot;AI.Evolui&quot;. <strong>Não</strong> enviamos prontuário, evolução clínica completa, diagnósticos
                ou anexos clínicos para o Google Calendar.
              </li>
              <li>
                <strong>Importar do Google:</strong> se o profissional usar &quot;Importar do Google&quot; ou
                sincronização automática, lemos eventos com hora definida no calendário principal (janela configurada
                no servidor, tipicamente 7 dias passados a 90 dias futuros) e criamos/atualizamos marcações na AI.Evolui
                com origem <em>Google Sync</em>. Marcações criadas manualmente na AI.Evolui não são sobrescritas por
                importação.
              </li>
              <li>
                <strong>Fonte de verdade:</strong> para conflitos de horário, a agenda interna da AI.Evolui prevalece.
              </li>
              <li>
                Armazenamos o identificador do evento Google (<code className="text-sm">googleCalendarEventId</code>)
                para evitar duplicações e permitir atualizações.
              </li>
            </ul>

            <h3 className="text-lg font-medium text-slate-900 dark:text-white mt-4 mb-2">
              8.3 Google Drive — o que fazemos
            </h3>
            <ul className="list-disc list-inside space-y-2 ml-2 mb-4">
              <li>
                Quando o profissional opta por guardar PDF no Drive, criamos ou usamos a pasta &quot;EvoluAI&quot; e
                enviamos o PDF gerado pela aplicação.
              </li>
              <li>
                O escopo <code className="text-sm">drive.file</code> limita o acesso a arquivos criados ou abertos
                pela AI.Evolui; não listamos nem lemos o Drive completo do usuário.
              </li>
            </ul>

            <h3 className="text-lg font-medium text-slate-900 dark:text-white mt-4 mb-2">
              8.4 Tokens e armazenamento
            </h3>
            <p className="mb-3">
              Tokens de acesso e atualização OAuth são guardados de forma segura na base de dados do servidor (tabela
              de contas OAuth), associados apenas ao profissional que autorizou. São usados exclusivamente para as
              operações descritas acima enquanto a ligação estiver ativa.
            </p>

            <h3 className="text-lg font-medium text-slate-900 dark:text-white mt-4 mb-2">
              8.5 Revogação
            </h3>
            <p className="mb-3">
              O profissional pode revogar o acesso a qualquer momento em{" "}
              <a
                href="https://myaccount.google.com/permissions"
                className="text-blue-500 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                https://myaccount.google.com/permissions
              </a>
              . Após revogação, deixamos de sincronizar com Google até nova autorização.
            </p>

            <h3 className="text-lg font-medium text-slate-900 dark:text-white mt-4 mb-2">
              8.6 Google API Services User Data Policy
            </h3>
            <p>
              O uso de dados obtidos via Google APIs cumpre a{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                className="text-blue-500 hover:underline"
                target="_blank"
                rel="noopener noreferrer"
              >
                Google API Services User Data Policy
              </a>
              , incluindo requisitos de Limited Use: não utilizamos dados Google para publicidade, não vendemos esses
              dados e limitamos o uso ao funcionamento descrito nesta política.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-3">
              9. Direitos do titular (LGPD)
            </h2>
            <p className="mb-3">
              Você pode solicitar acesso, correção, exclusão, portabilidade, informação sobre compartilhamentos e
              revogação de consentimento:
            </p>
            <p>
              <strong>privacidade@aievolui.com.br</strong>
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-3">
              10. Alterações desta política
            </h2>
            <p>
              Podemos atualizar esta Política. Alterações relevantes serão comunicadas por e-mail ou na plataforma.
              A data de &quot;Última atualização&quot; no topo será revisada.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-3">
              11. Contato
            </h2>
            <ul className="space-y-1 ml-2">
              <li>
                <strong>Privacidade e dados:</strong>{" "}
                <span className="text-blue-400">privacidade@aievolui.com.br</span>
              </li>
              <li>
                <strong>Contato geral:</strong>{" "}
                <span className="text-blue-400">contato@aievolui.com.br</span>
              </li>
              <li>
                <strong>Suporte:</strong>{" "}
                <span className="text-blue-400">suporte@aievolui.com.br</span>
              </li>
            </ul>
          </section>
        </div>

        <div className="mt-8 flex flex-wrap gap-4 justify-center">
          <Link
            href="/terms"
            className="inline-flex items-center gap-2 border border-slate-300 dark:border-slate-600 px-6 py-3 rounded-lg font-medium transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Termos de Uso
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium transition-colors"
          >
            Criar conta
          </Link>
        </div>
      </div>
    </div>
  );
}
