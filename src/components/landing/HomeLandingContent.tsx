"use client";

/** Baseline versionado: `baseline-original/HomeLandingContent.tsx` — palavra-chave de restauração: **retorno ao estado original**. */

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
import { professionOptions } from "@/lib/profession-options";
import { cn } from "@/lib/utils";

/** Altura e padding unificados dos CTAs do hero (referência: botão «Fazer Login»). */
const HERO_CTA_CLASS =
  "flex h-[4.75rem] w-full items-center justify-center px-6 text-center text-xl font-semibold leading-tight shadow-xl transition-all hover:scale-105 hover:shadow-2xl sm:px-8 sm:text-2xl whitespace-normal";

function NavAnchor({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a
      href={href}
      className={cn(
        "text-slate-600 transition-colors hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400",
        className,
      )}
    >
      {children}
    </a>
  );
}

const SCREENSHOT_BASE = {
  light: "/images/landing/screenshots/light/",
  dark: "/images/landing/screenshots/dark/",
} as const;

function benefitShotUrl(folder: keyof typeof SCREENSHOT_BASE, filename: string) {
  return `${SCREENSHOT_BASE[folder]}${encodeURIComponent(filename)}`;
}

/** Miniatura temática (light/dark) para a barra de benefícios — altura contida, harmonia com o texto. */
function BenefitThemedImage({
  lightFile,
  darkFile,
  alt,
}: {
  lightFile: string;
  darkFile: string;
  alt: string;
}) {
  return (
    <div className="mb-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-sm dark:border-slate-700 dark:bg-slate-800/80">
      <Image
        src={benefitShotUrl("light", lightFile)}
        alt={alt}
        width={480}
        height={280}
        className="block max-h-[150px] w-full object-cover object-top dark:hidden md:max-h-[160px]"
        sizes="(max-width: 768px) 100vw, 33vw"
        unoptimized
      />
      <Image
        src={benefitShotUrl("dark", darkFile)}
        alt={alt}
        width={480}
        height={280}
        className="hidden max-h-[150px] w-full object-cover object-top dark:block md:max-h-[160px]"
        sizes="(max-width: 768px) 100vw, 33vw"
        unoptimized
      />
    </div>
  );
}

/** Captura temática para grelha de funcionalidades (4 colunas). */
function FeatureGalleryImage({
  lightFile,
  darkFile,
  alt,
}: {
  lightFile: string;
  darkFile: string;
  alt: string;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-sm dark:border-slate-700 dark:bg-slate-800/80">
      <Image
        src={benefitShotUrl("light", lightFile)}
        alt={alt}
        width={520}
        height={320}
        className="block max-h-[132px] w-full object-cover object-top dark:hidden sm:max-h-[150px] md:max-h-[168px]"
        sizes="(max-width: 640px) 50vw, 25vw"
        unoptimized
      />
      <Image
        src={benefitShotUrl("dark", darkFile)}
        alt={alt}
        width={520}
        height={320}
        className="hidden max-h-[132px] w-full object-cover object-top dark:block sm:max-h-[150px] md:max-h-[168px]"
        sizes="(max-width: 640px) 50vw, 25vw"
        unoptimized
      />
    </div>
  );
}

const FUNCIONALIDADES_GALERIA = [
  {
    lightFile: "6- edição 2 light.png",
    darkFile: "6- edição 2 dark.png",
    caption: "Detecta que seu paciente já existe",
    alt: "Detecção de paciente já cadastrado na AI.Evolui",
  },
  {
    lightFile: "14 pacientes light.png",
    darkFile: "14 pacientes dark.png",
    caption: "Organiza seus pacientes em cards com informações",
    alt: "Lista de pacientes em cards na AI.Evolui",
  },
  {
    lightFile: "16 actions light.png",
    darkFile: "16 actions dark.png",
    caption: "Marca ações a serem feitas pelo profissional e pelo paciente",
    alt: "Ações para profissional e paciente na AI.Evolui",
  },
  {
    lightFile: "17 orientações light.png",
    darkFile: "17 orientações dark.png",
    caption: "Organiza as orientações para o paciente",
    alt: "Orientações ao paciente na AI.Evolui",
  },
  {
    lightFile: "22 visual 3 light.png",
    darkFile: "22 visual 3 dark.png",
    caption: "Cria gráficos da evolução clínica do paciente",
    alt: "Gráficos da evolução clínica na AI.Evolui",
  },
  {
    lightFile: "25 docs 3 light.png",
    darkFile: "25 docs 3 dark.png",
    caption: "Você pode gerar documentos direto com a IA",
    alt: "Geração de documentos com IA na AI.Evolui",
  },
  {
    lightFile: "26 docs modelo light.png",
    darkFile: "26 docs modelo dark.png",
    caption: "Pode carregar um modelo de documento que já usa e a IA irá lembrar",
    alt: "Modelo de documento para a IA na AI.Evolui",
  },
  {
    lightFile: "29 perfil clinico light.png",
    darkFile: "29 perfil clinico dark.png",
    caption: "Gera o seu perfil de atendimento",
    alt: "Perfil de atendimento na AI.Evolui",
  },
] as const;

export function HomeLandingContent() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50">
      <header className="w-full border-b border-slate-200/80 bg-slate-50/90 px-4 py-3 backdrop-blur dark:border-slate-800/80 dark:bg-slate-950/90 md:px-8">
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
            <span className="text-xl font-bold leading-none text-slate-900 dark:text-white md:text-2xl">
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
          className="container mx-auto grid max-w-6xl grid-cols-2 gap-2 px-3 py-3 md:hidden"
        >
          <NavAnchor
            href="#como-funciona"
            className="block rounded-lg border border-slate-200/90 bg-white/90 px-2 py-2.5 text-center text-sm font-medium leading-snug shadow-sm dark:border-slate-700 dark:bg-slate-800/90 dark:shadow-none"
          >
            Como funciona
          </NavAnchor>
          <NavAnchor
            href="#para-quem"
            className="block rounded-lg border border-slate-200/90 bg-white/90 px-2 py-2.5 text-center text-sm font-medium leading-snug shadow-sm dark:border-slate-700 dark:bg-slate-800/90 dark:shadow-none"
          >
            Para quem é
          </NavAnchor>
          <NavAnchor
            href="#funcionalidades"
            className="block rounded-lg border border-slate-200/90 bg-white/90 px-2 py-2.5 text-center text-sm font-medium leading-snug shadow-sm dark:border-slate-700 dark:bg-slate-800/90 dark:shadow-none"
          >
            Funcionalidades
          </NavAnchor>
          <NavAnchor
            href="#seguranca"
            className="block rounded-lg border border-slate-200/90 bg-white/90 px-2 py-2.5 text-center text-sm font-medium leading-snug shadow-sm dark:border-slate-700 dark:bg-slate-800/90 dark:shadow-none"
          >
            Segurança
          </NavAnchor>
          <NavAnchor
            href="#faq"
            className="col-span-2 rounded-lg border border-slate-200/90 bg-white/90 px-2 py-2.5 text-center text-sm font-medium leading-snug shadow-sm dark:border-slate-700 dark:bg-slate-800/90 dark:shadow-none"
          >
            Dúvidas
          </NavAnchor>
        </nav>
      </header>

      {/* 1. Hero */}
      <section className="relative bg-gradient-to-b from-slate-200 via-blue-100 to-slate-50 px-4 pt-16 pb-12 dark:from-slate-900 dark:via-blue-950 dark:to-slate-950 md:pt-24 md:pb-16">
        <div className="container mx-auto max-w-4xl text-center">
          <h1 className="mb-4 text-4xl leading-tight font-bold text-slate-900 md:text-6xl dark:text-white">
            Faça seus atendimentos.
            <br />
            <span className="text-blue-600 dark:text-blue-400">Deixe a burocracia com a IA.</span>
          </h1>
          <p className="mx-auto mb-8 max-w-2xl text-lg leading-relaxed text-slate-600 md:text-xl dark:text-slate-300">
            Com áudios rápidos e imagens fáceis, você cria prontuários e documentos, cuida da sua agenda e do
            financeiro e ainda discute casos. Mais foco no paciente, menos foco na tela e no teclado.
          </p>
          <div className="mb-10 flex w-full max-w-xl flex-col items-center gap-5 mx-auto">
            <Link href="/login" className="w-full">
              <Button
                size="lg"
                className={cn(
                  HERO_CTA_CLASS,
                  "bg-white text-blue-600 hover:bg-slate-100 dark:bg-white dark:text-blue-600 dark:hover:bg-slate-100",
                )}
              >
                Fazer Login
              </Button>
            </Link>
            <Link href="/register" className="w-full">
              <Button
                size="lg"
                className={cn(
                  HERO_CTA_CLASS,
                  "bg-blue-600 text-white hover:bg-blue-700",
                )}
              >
                Cadastre-se e aproveite 14 dias grátis
              </Button>
            </Link>
            <Button
              size="lg"
              variant="outline"
              className={cn(
                HERO_CTA_CLASS,
                "border-slate-300 bg-white text-blue-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-white dark:text-blue-600 dark:hover:bg-slate-100",
              )}
              asChild
            >
              <a href="#como-funciona">Ver a plataforma</a>
            </Button>
            <Link href="/planos" className="w-full">
              <Button
                size="lg"
                className={cn(
                  HERO_CTA_CLASS,
                  "bg-blue-600 text-white hover:bg-blue-700",
                )}
              >
                Ver planos e preços
              </Button>
            </Link>
            <Link href="/como-baixar-app" className="w-full">
              <Button
                size="lg"
                className={cn(
                  HERO_CTA_CLASS,
                  "bg-white text-blue-600 hover:bg-slate-100 dark:bg-white dark:text-blue-600 dark:hover:bg-slate-100",
                )}
              >
                Veja como baixar o app
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Barra de benefícios (prints 19, 3 e 7 — acima do texto, enquadrados) */}
      <section className="border-y border-slate-200 bg-white px-4 py-10 dark:border-slate-800 dark:bg-slate-900">
        <div className="container mx-auto grid max-w-5xl gap-8 md:grid-cols-3 md:gap-8">
          {(
            [
              {
                icon: Sparkles,
                title: "Documentação estruturada",
                text: "Resumo e evolução organizados para você revisar e usar no dia a dia.",
                lightFile: "19 evolução salvas light.png",
                darkFile: "19 evolução salvas dark.png",
                alt: "Lista de evoluções salvas na AI.Evolui",
              },
              {
                icon: Clock,
                title: "Fluxo mais rápido",
                text: "Menos digitação repetitiva entre uma consulta e outra.",
                lightFile: "3- gravando light.png",
                darkFile: "3- gravando dark.png",
                alt: "Gravação de evolução em andamento na AI.Evolui",
              },
              {
                icon: Stethoscope,
                title: "Feito para a saúde",
                text: "Linguagem e fluxo pensados para quem atende, não para planilhas.",
                lightFile: "7- edição 3 light.png",
                darkFile: "7- edição 3 dark.png",
                alt: "Edição da evolução clínica na AI.Evolui",
              },
            ] as const
          ).map(({ icon: Icon, title, text, lightFile, darkFile, alt }) => (
            <div key={title} className="flex flex-col">
              <BenefitThemedImage lightFile={lightFile} darkFile={darkFile} alt={alt} />
              <div className="flex gap-3 text-left">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600/15 text-blue-600 dark:text-blue-400">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white">{title}</p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{text}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Como funciona */}
      <section id="como-funciona" className="scroll-mt-24 bg-slate-50 px-4 py-14 dark:bg-slate-950 md:py-20">
        <div className="container mx-auto max-w-6xl">
          <h2 className="mb-3 text-center text-3xl font-bold text-slate-900 md:text-4xl dark:text-white">
            Simples assim
          </h2>
          <p className="mx-auto mb-12 max-w-2xl text-center text-slate-600 dark:text-slate-400">
            Três passos do áudio ao material clínico pronto para revisão.
          </p>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-8">
            <Card className="border-slate-200 bg-white transition-all hover:border-blue-500 dark:border-slate-800 dark:bg-slate-900">
              <CardContent className="pt-6 text-center">
                <div className="mb-4 flex justify-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600/20">
                    <Mic className="h-8 w-8 text-blue-500 dark:text-blue-400" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">1. Grave</h3>
                <p className="mt-2 text-slate-600 dark:text-slate-400">
                  Registre o áudio da consulta no seu dispositivo, com fluxo guiado no app.
                </p>
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-white transition-all hover:border-blue-500 dark:border-slate-800 dark:bg-slate-900">
              <CardContent className="pt-6 text-center">
                <div className="mb-4 flex justify-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600/20">
                    <Brain className="h-8 w-8 text-blue-500 dark:text-blue-400" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">2. IA processa</h3>
                <p className="mt-2 text-slate-600 dark:text-slate-400">
                  Transcrição e organização em seções clínicas para você validar com segurança.
                </p>
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-white transition-all hover:border-blue-500 dark:border-slate-800 dark:bg-slate-900">
              <CardContent className="pt-6 text-center">
                <div className="mb-4 flex justify-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600/20">
                    <FileText className="h-8 w-8 text-blue-500 dark:text-blue-400" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">3. Pronto para revisar</h3>
                <p className="mt-2 text-slate-600 dark:text-slate-400">
                  Resumo clínico e histórico alinhados ao que foi dito na consulta — você mantém o controle final.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* 4. Antes x Depois */}
      <section className="bg-white px-4 py-14 dark:bg-slate-900 md:py-20">
        <div className="container mx-auto max-w-5xl">
          <h2 className="mb-3 text-center text-3xl font-bold text-slate-900 md:text-4xl dark:text-white">
            Do improviso ao padrão clínico
          </h2>
          <p className="mx-auto mb-10 max-w-2xl text-center text-slate-600 dark:text-slate-400">
            A ideia não é substituir o profissional — é reduzir atrito entre o que você ouve e o que precisa ficar
            documentado.
          </p>
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950">
              <CardContent className="pt-6">
                <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Antes
                </p>
                <ul className="space-y-3 text-slate-700 dark:text-slate-300">
                  <li className="flex gap-2">
                    <span className="text-slate-400">—</span>
                    Anotações soltas e retrabalho depois do plantão
                  </li>
                  <li className="flex gap-2">
                    <span className="text-slate-400">—</span>
                    Transcrição manual longa entre consultas
                  </li>
                  <li className="flex gap-2">
                    <span className="text-slate-400">—</span>
                    Risco de esquecer detalhes importantes do atendimento
                  </li>
                </ul>
              </CardContent>
            </Card>
            <Card className="border-blue-200 bg-blue-50/80 dark:border-blue-900/60 dark:bg-blue-950/40">
              <CardContent className="pt-6">
                <p className="mb-4 text-sm font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                  Com a AI.Evolui
                </p>
                <ul className="space-y-3 text-slate-800 dark:text-slate-200">
                  {[
                    "Áudio vira texto estruturado em poucos instantes",
                    "Você revisa, ajusta e segue o atendimento",
                    "Histórico e resumo alinhados ao que foi falado na consulta",
                  ].map((line) => (
                    <li key={line} className="flex gap-2">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
                      {line}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* 5. Para quem é — cartões demonstrativos (mesmo visual do cadastro; não clicáveis) */}
      <section id="para-quem" className="scroll-mt-24 bg-slate-50 px-4 py-14 dark:bg-slate-950 md:py-20">
        <div className="container mx-auto max-w-6xl">
          <h2 className="mb-3 text-center text-3xl font-bold text-slate-900 md:text-4xl dark:text-white">
            Para quem é o AI.Evolui
          </h2>
          <p className="mx-auto mb-10 max-w-2xl text-center text-slate-600 dark:text-slate-400">
            Profissionais e equipes que precisam documentar atendimentos com qualidade, sem perder o ritmo do dia.
          </p>
          <div
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-3"
            role="list"
            aria-label="Profissões atendidas pela plataforma"
          >
            {professionOptions.map((option) => (
              <div
                key={option.value}
                role="listitem"
                className="flex min-h-[4.75rem] flex-col justify-center rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <span className="text-sm font-bold leading-snug text-slate-900 dark:text-white">{option.label}</span>
                <span className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{option.council}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Funcionalidades */}
      <section id="funcionalidades" className="scroll-mt-24 bg-white px-4 py-14 dark:bg-slate-900 md:py-20">
        <div className="container mx-auto max-w-6xl">
          <h2 className="mb-3 text-center text-3xl font-bold text-slate-900 md:text-4xl dark:text-white">
            Além da evolução em texto
          </h2>
          <p className="mx-auto mb-10 max-w-2xl text-center text-slate-600 dark:text-slate-400">
            A plataforma reúne fluxos que acompanham o ciclo do atendimento — da captação do áudio à organização do que
            importa para o cuidado.
          </p>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-5">
            {FUNCIONALIDADES_GALERIA.map((item) => (
              <figure key={item.caption} className="flex flex-col gap-2.5">
                <figcaption className="flex min-h-[3.25rem] items-center justify-center rounded-lg border border-blue-200/90 bg-blue-50/95 px-2.5 py-2.5 text-center text-xs font-bold leading-snug text-slate-900 shadow-sm sm:px-3 sm:text-sm dark:border-blue-900/55 dark:bg-blue-950/40 dark:text-slate-50 dark:shadow-none">
                  {item.caption}
                </figcaption>
                <FeatureGalleryImage lightFile={item.lightFile} darkFile={item.darkFile} alt={item.alt} />
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* 7. Segurança / LGPD */}
      <section id="seguranca" className="scroll-mt-24 border-y border-slate-200 bg-slate-50 px-4 py-14 dark:border-slate-800 dark:bg-slate-950 md:py-20">
        <div className="container mx-auto max-w-4xl">
          <div className="mb-6 flex justify-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-600/15 text-blue-600 dark:text-blue-400">
              <Shield className="h-7 w-7" />
            </div>
          </div>
          <h2 className="mb-3 text-center text-3xl font-bold text-slate-900 md:text-4xl dark:text-white">
            Segurança e responsabilidade com dados
          </h2>
          <p className="mx-auto mb-8 text-center text-slate-600 dark:text-slate-400">
            Dados de saúde exigem cuidado. A AI.Evolui é construída com princípios de privacidade e governança desde o
            desenho do produto.
          </p>
          <ul className="mx-auto max-w-2xl space-y-3 text-slate-700 dark:text-slate-300">
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
              Conformidade com a LGPD como referência no tratamento de dados pessoais e sensíveis
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
              Acesso autenticado às áreas do sistema que contêm informação clínica
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
              Boas práticas de validação e camadas de servidor para operações sensíveis
            </li>
          </ul>
        </div>
      </section>

      {/* 8. FAQ */}
      <section id="faq" className="scroll-mt-24 bg-white px-4 py-14 dark:bg-slate-900 md:py-20">
        <div className="container mx-auto max-w-3xl">
          <h2 className="mb-10 text-center text-3xl font-bold text-slate-900 md:text-4xl dark:text-white">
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
                className="group rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-950"
              >
                <summary className="cursor-pointer list-none font-semibold text-slate-900 outline-none marker:content-none dark:text-white [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-2">
                    {item.q}
                    <span className="text-slate-400 transition group-open:rotate-180">▼</span>
                  </span>
                </summary>
                <p className="mt-3 border-t border-slate-200 pt-3 text-sm text-slate-600 dark:border-slate-700 dark:text-slate-400">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* 9. CTA final */}
      <section className="bg-gradient-to-b from-blue-100 to-slate-50 px-4 py-16 dark:from-blue-950 dark:to-slate-950 md:py-24">
        <div className="container mx-auto max-w-3xl text-center">
          <h2 className="mb-4 text-3xl font-bold text-slate-900 md:text-4xl dark:text-white">
            Experimente na prática por 14 dias
          </h2>
          <p className="mb-8 text-lg text-slate-600 dark:text-slate-400">
            Entre, grave uma evolução de teste e veja o resultado com o seu jeito de atender.
          </p>
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
            <Link href="/register">
              <Button size="lg" className="bg-blue-600 px-8 py-6 text-lg font-semibold text-white hover:bg-blue-700">
                Começar teste grátis por 14 dias
              </Button>
            </Link>
            <Link href="/login">
              <Button size="lg" variant="outline" className="border-slate-300 bg-white px-8 py-6 text-lg dark:border-slate-600 dark:bg-slate-900">
                Fazer login
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <p>© {new Date().getFullYear()} AI.Evolui. Todos os direitos reservados.</p>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <Link href="/terms" className="hover:text-slate-700 dark:hover:text-slate-200 underline-offset-2 hover:underline">
            Termos de Uso
          </Link>
          <Link href="/privacidade" className="hover:text-slate-700 dark:hover:text-slate-200 underline-offset-2 hover:underline">
            Política de Privacidade
          </Link>
        </p>
      </footer>
    </div>
  );
}
