"use client";

/**
 * SNAPSHOT — padrão da landing (“estado original”).
 *
 * Se o usuário disser a palavra-chave: **retorno ao estado original**
 * → copiar este arquivo por cima de `../HomeLandingContent.tsx` (substituir o conteúdo inteiro).
 *
 * Não importar este módulo na aplicação; serve apenas como backup versionado.
 */

import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Brain,
  CheckCircle2,
  Clock,
  FileText,
  Mic,
  Shield,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

function NavAnchor({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="text-muted-foreground transition-colors hover:text-primary dark:text-muted-foreground dark:hover:text-primary"
    >
      {children}
    </a>
  );
}

export function HomeLandingContent() {
  return (
    <div className="min-h-screen bg-background text-foreground dark:bg-background ">
      <header className="w-full border-b border-border/80 bg-background/90 px-4 py-3 backdrop-blur dark:border-border/80 dark:bg-background/90 md:px-8">
        <div className="container mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 pr-14 md:pr-20">
          <Link href="/" className="inline-flex shrink-0 items-center gap-2.5">
            <Image
              src="/logo-light.png"
              alt=""
              width={258}
              height={168}
              className="block h-8 w-auto shrink-0 object-contain object-left dark:hidden"
              unoptimized
              priority
            />
            <Image
              src="/logo-dark.png"
              alt=""
              width={264}
              height={183}
              className="hidden h-8 w-auto shrink-0 object-contain object-left dark:block"
              unoptimized
              priority
            />
            <span className="text-xl font-bold leading-none text-foreground dark:text-white md:text-2xl">
              AI.Evolui
            </span>
          </Link>
          <nav className="hidden flex-wrap items-center justify-end gap-5 text-sm font-medium md:flex">
            <NavAnchor href="#como-funciona">Como funciona</NavAnchor>
            <NavAnchor href="#para-quem">Para quem é</NavAnchor>
            <NavAnchor href="#funcionalidades">Funcionalidades</NavAnchor>
            <NavAnchor href="#seguranca">Segurança</NavAnchor>
            <NavAnchor href="#faq">Dúvidas</NavAnchor>
          </nav>
        </div>
        <nav
          aria-label="Seções da página"
          className="container mx-auto flex max-w-6xl gap-4 overflow-x-auto py-2 text-sm font-medium md:hidden [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <NavAnchor href="#como-funciona">Como funciona</NavAnchor>
          <NavAnchor href="#para-quem">Para quem é</NavAnchor>
          <NavAnchor href="#funcionalidades">Funcionalidades</NavAnchor>
          <NavAnchor href="#seguranca">Segurança</NavAnchor>
          <NavAnchor href="#faq">Dúvidas</NavAnchor>
        </nav>
      </header>

      {/* 1. Hero */}
      <section className="relative bg-gradient-to-b from-muted via-primary/10 to-background px-4 pt-16 pb-12 dark:from-background dark:via-primary/20 dark:to-background md:pt-24 md:pb-16">
        <div className="container mx-auto max-w-4xl text-center">
          <h1 className="mb-4 text-4xl leading-tight font-bold text-foreground md:text-6xl dark:text-white">
            Evolua seus atendimentos.
            <br />
            <span className="text-primary dark:text-primary">Deixe a burocracia com a IA.</span>
          </h1>
          <p className="mx-auto mb-8 max-w-2xl text-lg leading-relaxed text-muted-foreground md:text-xl dark:text-muted-foreground">
            Grave o áudio da consulta e receba o prontuário e o resumo clínico estruturados em segundos. Mais foco no
            paciente, menos tempo no teclado.
          </p>
          <div className="mb-10 flex w-full max-w-xl flex-col items-center gap-5 mx-auto">
            <Link href="/login" className="w-full">
              <Button
                size="lg"
                className="w-full bg-card px-8 py-6 text-xl font-semibold text-primary shadow-xl transition-all hover:scale-105 hover:bg-muted hover:shadow-2xl dark:bg-card dark:text-primary dark:hover:bg-muted"
              >
                Fazer Login
              </Button>
            </Link>
            <Link href="/register" className="w-full">
              <Button
                size="lg"
                className="w-full bg-primary px-8 py-6 text-lg font-semibold text-white shadow-xl transition-all hover:scale-105 hover:bg-primary/90 hover:shadow-2xl"
              >
                Não tem login? Cadastre-se e ganhe 14 dias grátis
              </Button>
            </Link>
            <Button
              size="lg"
              variant="outline"
              className="w-full border-border bg-card px-8 py-6 text-lg font-semibold text-foreground shadow-xl transition-all hover:scale-105 hover:bg-background hover:shadow-2xl dark:border-border dark:bg-card dark:text-white dark:hover:bg-muted"
              asChild
            >
              <a href="#como-funciona">Ver a plataforma</a>
            </Button>
          </div>
        </div>
      </section>

      {/* 2. Barra de benefícios */}
      <section className="border-y border-border bg-card px-4 py-10 dark:border-border dark:bg-card">
        <div className="container mx-auto grid max-w-5xl gap-6 md:grid-cols-3">
          {[
            {
              icon: Sparkles,
              title: "Documentação estruturada",
              text: "Resumo e evolução organizados para você revisar e usar no dia a dia.",
            },
            {
              icon: Clock,
              title: "Fluxo mais rápido",
              text: "Menos digitação repetitiva entre uma consulta e outra.",
            },
            {
              icon: Stethoscope,
              title: "Feito para a saúde",
              text: "Linguagem e fluxo pensados para quem atende, não para planilhas.",
            },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-3 text-left">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary dark:text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold text-foreground dark:text-white">{title}</p>
                <p className="mt-1 text-sm text-muted-foreground dark:text-muted-foreground">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Como funciona */}
      <section id="como-funciona" className="scroll-mt-24 bg-background px-4 py-14 dark:bg-background md:py-20">
        <div className="container mx-auto max-w-6xl">
          <h2 className="mb-3 text-center text-3xl font-bold text-foreground md:text-4xl dark:text-white">
            Simples assim
          </h2>
          <p className="mx-auto mb-12 max-w-2xl text-center text-muted-foreground dark:text-muted-foreground">
            Três passos do áudio ao material clínico pronto para revisão.
          </p>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-8">
            <Card className="border-border bg-card transition-all hover:border-primary dark:border-border dark:bg-card">
              <CardContent className="pt-6 text-center">
                <div className="mb-4 flex justify-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/20">
                    <Mic className="h-8 w-8 text-primary dark:text-primary" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-foreground dark:text-white">1. Grave</h3>
                <p className="mt-2 text-muted-foreground dark:text-muted-foreground">
                  Registre o áudio da consulta no seu dispositivo, com fluxo guiado no app.
                </p>
              </CardContent>
            </Card>

            <Card className="border-border bg-card transition-all hover:border-primary dark:border-border dark:bg-card">
              <CardContent className="pt-6 text-center">
                <div className="mb-4 flex justify-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/20">
                    <Brain className="h-8 w-8 text-primary dark:text-primary" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-foreground dark:text-white">2. IA processa</h3>
                <p className="mt-2 text-muted-foreground dark:text-muted-foreground">
                  Transcrição e organização em seções clínicas para você validar com segurança.
                </p>
              </CardContent>
            </Card>

            <Card className="border-border bg-card transition-all hover:border-primary dark:border-border dark:bg-card">
              <CardContent className="pt-6 text-center">
                <div className="mb-4 flex justify-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/20">
                    <FileText className="h-8 w-8 text-primary dark:text-primary" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-foreground dark:text-white">3. Pronto para revisar</h3>
                <p className="mt-2 text-muted-foreground dark:text-muted-foreground">
                  Resumo clínico e histórico alinhados ao que foi dito na consulta — você mantém o controle final.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* 4. Antes x Depois */}
      <section className="bg-card px-4 py-14 dark:bg-card md:py-20">
        <div className="container mx-auto max-w-5xl">
          <h2 className="mb-3 text-center text-3xl font-bold text-foreground md:text-4xl dark:text-white">
            Do improviso ao padrão clínico
          </h2>
          <p className="mx-auto mb-10 max-w-2xl text-center text-muted-foreground dark:text-muted-foreground">
            A ideia não é substituir o profissional — é reduzir atrito entre o que você ouve e o que precisa ficar
            documentado.
          </p>
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="border-border bg-background dark:border-border dark:bg-background">
              <CardContent className="pt-6">
                <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground dark:text-muted-foreground">
                  Antes
                </p>
                <ul className="space-y-3 text-foreground/90 dark:text-muted-foreground">
                  <li className="flex gap-2">
                    <span className="text-muted-foreground">—</span>
                    Anotações soltas e retrabalho depois do plantão
                  </li>
                  <li className="flex gap-2">
                    <span className="text-muted-foreground">—</span>
                    Transcrição manual longa entre consultas
                  </li>
                  <li className="flex gap-2">
                    <span className="text-muted-foreground">—</span>
                    Risco de esquecer detalhes importantes do atendimento
                  </li>
                </ul>
              </CardContent>
            </Card>
            <Card className="border-primary/30 bg-primary/10 dark:border-primary/40 dark:bg-primary/15">
              <CardContent className="pt-6">
                <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-primary">
                  Com a AI.Evolui
                </p>
                <ul className="space-y-3 text-foreground dark:text-foreground">
                  {[
                    "Áudio vira texto estruturado em poucos instantes",
                    "Você revisa, ajusta e segue o atendimento",
                    "Histórico e resumo alinhados ao que foi falado na consulta",
                  ].map((line) => (
                    <li key={line} className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary dark:text-primary" />
                      {line}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* 5. Para quem é */}
      <section id="para-quem" className="scroll-mt-24 bg-background px-4 py-14 dark:bg-background md:py-20">
        <div className="container mx-auto max-w-6xl">
          <h2 className="mb-3 text-center text-3xl font-bold text-foreground md:text-4xl dark:text-white">
            Para quem é a AI.Evolui
          </h2>
          <p className="mx-auto mb-10 max-w-2xl text-center text-muted-foreground dark:text-muted-foreground">
            Profissionais e equipes que precisam documentar atendimentos com qualidade, sem perder o ritmo do dia.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { title: "Médicos e clínicas", text: "Agenda cheia e necessidade de prontuário consistente." },
              { title: "Nutricionistas", text: "Condutas, planos e evoluções com linguagem acessível ao paciente." },
              { title: "Psicólogos", text: "Registro fiel do que foi trabalhado, com tempo para escuta." },
              { title: "Outros profissionais da saúde", text: "Quem documenta consultas e quer menos atrito burocrático." },
            ].map((c) => (
              <Card key={c.title} className="border-border bg-card dark:border-border dark:bg-card">
                <CardContent className="pt-6">
                  <h3 className="font-bold text-foreground dark:text-white">{c.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground dark:text-muted-foreground">{c.text}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Funcionalidades */}
      <section id="funcionalidades" className="scroll-mt-24 bg-card px-4 py-14 dark:bg-card md:py-20">
        <div className="container mx-auto max-w-6xl">
          <h2 className="mb-3 text-center text-3xl font-bold text-foreground md:text-4xl dark:text-white">
            Além da evolução em texto
          </h2>
          <p className="mx-auto mb-10 max-w-2xl text-center text-muted-foreground dark:text-muted-foreground">
            A plataforma reúne fluxos que acompanham o ciclo do atendimento — da captação do áudio à organização do que
            importa para o cuidado.
          </p>
          <div className="mb-10 grid gap-4 md:grid-cols-2">
            {[
              "Fichas e histórico do paciente em um só lugar",
              "Geração de documentos clínicos auxiliados por IA (com sua revisão)",
              "Fluxo pensado para evoluções por áudio e anexos",
            ].map((t) => (
              <div
                key={t}
                className="flex items-start gap-3 rounded-xl border border-border bg-background px-4 py-3 dark:border-border dark:bg-background"
              >
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary dark:text-primary" />
                <span className="text-foreground dark:text-foreground">{t}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Segurança / LGPD */}
      <section id="seguranca" className="scroll-mt-24 border-y border-border bg-background px-4 py-14 dark:border-border dark:bg-background md:py-20">
        <div className="container mx-auto max-w-4xl">
          <div className="mb-6 flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-primary dark:text-primary">
              <Shield className="h-7 w-7" />
            </div>
          </div>
          <h2 className="mb-3 text-center text-3xl font-bold text-foreground md:text-4xl dark:text-white">
            Segurança e responsabilidade com dados
          </h2>
          <p className="mx-auto mb-8 text-center text-muted-foreground dark:text-muted-foreground">
            Dados de saúde exigem cuidado. A AI.Evolui é construída com princípios de privacidade e governança desde o
            desenho do produto.
          </p>
          <ul className="mx-auto max-w-2xl space-y-3 text-foreground/90 dark:text-muted-foreground">
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary dark:text-primary" />
              Conformidade com a LGPD como referência no tratamento de dados pessoais e sensíveis
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary dark:text-primary" />
              Acesso autenticado às áreas do sistema que contêm informação clínica
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary dark:text-primary" />
              Boas práticas de validação e camadas de servidor para operações sensíveis
            </li>
          </ul>
        </div>
      </section>

      {/* 8. FAQ */}
      <section id="faq" className="scroll-mt-24 bg-card px-4 py-14 dark:bg-card md:py-20">
        <div className="container mx-auto max-w-3xl">
          <h2 className="mb-10 text-center text-3xl font-bold text-foreground md:text-4xl dark:text-white">
            Dúvidas frequentes
          </h2>
          <div className="space-y-2">
            {[
              {
                q: "Preciso instalar algum programa no computador?",
                a: "Não. Você usa a AI.Evolui pelo navegador, com experiência otimizada para desktop e mobile.",
              },
              {
                q: "Funciona no celular?",
                a: "Sim. Você pode acompanhar fluxos e revisões no smartphone quando fizer sentido para a sua rotina.",
              },
              {
                q: "Quanto tempo leva para gerar o material após o áudio?",
                a: "Em condições normais de uso, o processamento é rápido; o tempo exato pode variar com duração do áudio e carga do serviço.",
              },
              {
                q: "Eu posso revisar e editar antes de considerar pronto?",
                a: "Sim. A proposta é IA como assistente: você mantém a palavra final sobre o que fica registrado.",
              },
              {
                q: "Quem pode acessar os dados dos meus pacientes?",
                a: "O acesso é vinculado à sua conta autenticada e às regras do produto. Detalhes de plano e equipe aparecem na área logada.",
              },
            ].map((item) => (
              <details
                key={item.q}
                className="group rounded-xl border border-border bg-background px-4 py-3 dark:border-border dark:bg-background"
              >
                <summary className="cursor-pointer list-none font-semibold text-foreground outline-none marker:content-none dark:text-white [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-2">
                    {item.q}
                    <span className="text-muted-foreground transition group-open:rotate-180">▼</span>
                  </span>
                </summary>
                <p className="mt-3 border-t border-border pt-3 text-sm text-muted-foreground dark:border-border dark:text-muted-foreground">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 9. CTA final */}
      <section className="bg-gradient-to-b from-primary/10 to-background px-4 py-16 dark:from-primary/20 dark:to-background md:py-24">
        <div className="container mx-auto max-w-3xl text-center">
          <h2 className="mb-4 text-3xl font-bold text-foreground md:text-4xl dark:text-white">
            Experimente na prática por 14 dias
          </h2>
          <p className="mb-8 text-lg text-muted-foreground dark:text-muted-foreground">
            Entre, grave uma evolução de teste e veja o resultado com o seu jeito de atender.
          </p>
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
            <Link href="/register">
              <Button size="lg" className="bg-primary px-8 py-6 text-lg font-semibold text-white hover:bg-primary/90">
                Começar teste grátis por 14 dias
              </Button>
            </Link>
            <Link href="/login">
              <Button size="lg" variant="outline" className="border-border bg-card px-8 py-6 text-lg dark:border-border dark:bg-card">
                Fazer login
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground dark:border-border dark:bg-card dark:text-muted-foreground">
        <p>© {new Date().getFullYear()} AI.Evolui. Todos os direitos reservados.</p>
      </footer>
    </div>
  );
}
