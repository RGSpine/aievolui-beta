"use client";

import Link from "next/link";
import Image from "next/image";
import { Mic, Brain, FileText } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50">
      {/* Header com Branding */}
      <header className="w-full py-3 px-8">
        <div className="container mx-auto">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5"
          >
            <Image
              src="/logo-light.png"
              alt="AI.Evolui Logo"
              width={258}
              height={168}
              className="block dark:hidden h-8 w-auto shrink-0 object-contain object-left"
              unoptimized
              priority
            />
            <Image
              src="/logo-dark.png"
              alt="AI.Evolui Logo"
              width={264}
              height={183}
              className="hidden dark:block h-8 w-auto shrink-0 object-contain object-left"
              unoptimized
              priority
            />
            <h2 className="text-2xl font-bold leading-none text-slate-900 dark:text-white">
              AI.Evolui
            </h2>
          </Link>
        </div>
      </header>
      
      {/* Hero Section */}
      <section className="relative bg-gradient-to-b from-slate-200 dark:from-slate-900 via-blue-100 dark:via-blue-950 to-slate-50 dark:to-slate-950 pt-20 pb-10 md:pt-32 md:pb-12 px-4">
        <div className="container mx-auto max-w-4xl text-center">
          <h1 className="text-4xl md:text-6xl font-bold text-slate-900 dark:text-white mb-6 leading-tight">
            Evolua seus atendimentos.
            <br />
            <span className="text-blue-600 dark:text-blue-400">Deixe a burocracia com a IA.</span>
          </h1>
          <p className="text-lg md:text-xl text-slate-600 dark:text-slate-300 mb-10 max-w-2xl mx-auto leading-relaxed">
            Grave o áudio da consulta e receba o prontuário e o resumo clínico prontos em segundos. 
            Foco no paciente, não no papel.
          </p>
          <div className="flex flex-col items-center gap-5">
            <Link href="/login">
              <Button
                size="lg"
                className="bg-white text-blue-600 text-xl font-semibold px-8 py-6 rounded-lg shadow-xl hover:bg-slate-100 hover:shadow-2xl transition-all transform hover:scale-105"
              >
                Fazer Login
              </Button>
            </Link>
            <Link href="/register">
              <Button
                size="lg"
                className="bg-blue-600 hover:bg-blue-700 text-white text-lg px-8 py-6 rounded-lg shadow-xl hover:shadow-2xl transition-all transform hover:scale-105"
              >
                Não tem login? Cadastre-se e ganhe 14 dias grátis
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Seção "Como Funciona" */}
      <section className="pt-8 pb-16 md:pt-10 md:pb-24 px-4 bg-slate-50 dark:bg-slate-950">
        <div className="container mx-auto max-w-6xl">
          <h2 className="text-3xl md:text-4xl font-bold text-center text-slate-900 dark:text-white mb-12">
            Simples assim:
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8">
            {/* Card 1 */}
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-all">
              <CardContent className="pt-6 text-center">
                <div className="flex justify-center mb-4">
                  <div className="w-16 h-16 rounded-full bg-blue-600/20 flex items-center justify-center">
                    <Mic className="w-8 h-8 text-blue-500 dark:text-blue-400" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">1. Grave</h3>
                <p className="text-slate-600 dark:text-slate-400">
                  Registre o áudio da consulta no seu dispositivo.
                </p>
              </CardContent>
            </Card>

            {/* Card 2 */}
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-all">
              <CardContent className="pt-6 text-center">
                <div className="flex justify-center mb-4">
                  <div className="w-16 h-16 rounded-full bg-blue-600/20 flex items-center justify-center">
                    <Brain className="w-8 h-8 text-blue-500 dark:text-blue-400" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">2. IA Processa</h3>
                <p className="text-slate-600 dark:text-slate-400">
                  Nossa inteligência transcreve e estrutura as informações.
                </p>
              </CardContent>
            </Card>

            {/* Card 3 */}
            <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-all">
              <CardContent className="pt-6 text-center">
                <div className="flex justify-center mb-4">
                  <div className="w-16 h-16 rounded-full bg-blue-600/20 flex items-center justify-center">
                    <FileText className="w-8 h-8 text-blue-500 dark:text-blue-400" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">3. Pronto</h3>
                <p className="text-slate-600 dark:text-slate-400">
                  Receba o resumo clínico e o histórico prontos para usar.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

    </div>
  );
}
