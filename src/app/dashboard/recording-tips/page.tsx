"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Mic, Clock, Volume2, FileText, Layers, AlertTriangle, CheckCircle, Lightbulb } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default function RecordingTipsPage() {
  const router = useRouter();
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-10">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors mb-6"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </button>

          <div className="text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-blue-500/10 border border-blue-500/20 mb-4">
              <Lightbulb className="h-8 w-8 text-blue-500" />
            </div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">
              Dicas para a melhor gravação
            </h1>
            <p className="text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
              Siga estas orientações para que a IA gere evoluções com a máxima qualidade e fidelidade.
            </p>
          </div>
        </div>

        {/* ===== FLUXOGRAMA VISUAL ===== */}

        {/* Passo 1 - Tempo */}
        <div className="relative">
          {/* Linha conectora */}
          <div className="absolute left-8 top-16 bottom-0 w-0.5 bg-gradient-to-b from-blue-500 via-green-500 via-yellow-500 to-red-500 hidden md:block" />

          {/* Card 1 - Tempo ideal */}
          <div className="relative flex gap-4 mb-6">
            <div className="flex-shrink-0 z-10">
              <div className="w-16 h-16 rounded-full bg-blue-500/10 border-2 border-blue-500 flex items-center justify-center">
                <Clock className="h-7 w-7 text-blue-500" />
              </div>
            </div>
            <Card className="flex-1 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardContent className="pt-5 pb-5">
                <h3 className="text-lg font-semibold text-blue-600 dark:text-blue-400 mb-3">
                  1. Tempo de gravação
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-3 p-2.5 bg-green-500/5 border border-green-500/20 rounded-lg">
                    <CheckCircle className="h-5 w-5 text-green-500 flex-shrink-0" />
                    <span className="text-slate-700 dark:text-slate-300">
                      <strong className="text-green-600 dark:text-green-400">Ideal:</strong> até 15 minutos por gravação
                    </span>
                  </div>
                  <div className="flex items-center gap-3 p-2.5 bg-yellow-500/5 border border-yellow-500/20 rounded-lg">
                    <AlertTriangle className="h-5 w-5 text-yellow-500 flex-shrink-0" />
                    <span className="text-slate-700 dark:text-slate-300">
                      <strong className="text-yellow-600 dark:text-yellow-400">Aceitável:</strong> até 25 minutos
                    </span>
                  </div>
                  <div className="flex items-center gap-3 p-2.5 bg-red-500/5 border border-red-500/20 rounded-lg">
                    <AlertTriangle className="h-5 w-5 text-red-500 flex-shrink-0" />
                    <span className="text-slate-700 dark:text-slate-300">
                      <strong className="text-red-600 dark:text-red-400">Evite:</strong> acima de 25 minutos sem pausar
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Card 2 - Ambiente */}
          <div className="relative flex gap-4 mb-6">
            <div className="flex-shrink-0 z-10">
              <div className="w-16 h-16 rounded-full bg-green-500/10 border-2 border-green-500 flex items-center justify-center">
                <Volume2 className="h-7 w-7 text-green-500" />
              </div>
            </div>
            <Card className="flex-1 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardContent className="pt-5 pb-5">
                <h3 className="text-lg font-semibold text-green-600 dark:text-green-400 mb-3">
                  2. Ambiente e clareza
                </h3>
                <ul className="space-y-2 text-slate-700 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-green-500 mt-1 flex-shrink-0" />
                    <span>Grave em um ambiente <strong>silencioso</strong>, sem conversas paralelas ou ruídos de fundo</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-green-500 mt-1 flex-shrink-0" />
                    <span>Mantenha o celular ou computador <strong>próximo</strong> de quem está falando</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-green-500 mt-1 flex-shrink-0" />
                    <span>Fale com <strong>clareza</strong>, especialmente nomes de medicamentos, diagnósticos e valores numéricos</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-green-500 mt-1 flex-shrink-0" />
                    <span>Evite falar <strong>simultaneamente</strong> com o paciente durante a gravação</span>
                  </li>
                </ul>
              </CardContent>
            </Card>
          </div>

          {/* Card 3 - Exames */}
          <div className="relative flex gap-4 mb-6">
            <div className="flex-shrink-0 z-10">
              <div className="w-16 h-16 rounded-full bg-purple-500/10 border-2 border-purple-500 flex items-center justify-center">
                <FileText className="h-7 w-7 text-purple-500" />
              </div>
            </div>
            <Card className="flex-1 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardContent className="pt-5 pb-5">
                <h3 className="text-lg font-semibold text-purple-600 dark:text-purple-400 mb-3">
                  3. Anexando exames
                </h3>
                <ul className="space-y-2 text-slate-700 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-purple-500 mt-0.5 flex-shrink-0" />
                    <strong>Anexe os exames antes de gravar</strong> para que a IA considere tudo junto
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-purple-500 mt-0.5 flex-shrink-0" />
                    Se for anexar exames, prefira gravações mais curtas (até 15 minutos)
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-purple-500 mt-0.5 flex-shrink-0" />
                    Você pode anexar até <strong>3 arquivos</strong> (PDF ou imagem)
                  </li>
                </ul>
              </CardContent>
            </Card>
          </div>

          {/* Card 4 - Consultas longas */}
          <div className="relative flex gap-4 mb-6">
            <div className="flex-shrink-0 z-10">
              <div className="w-16 h-16 rounded-full bg-orange-500/10 border-2 border-orange-500 flex items-center justify-center">
                <Layers className="h-7 w-7 text-orange-500" />
              </div>
            </div>
            <Card className="flex-1 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardContent className="pt-5 pb-5">
                <h3 className="text-lg font-semibold text-orange-600 dark:text-orange-400 mb-3">
                  4. Consultas longas? Grave em partes!
                </h3>
                <p className="text-slate-700 dark:text-slate-300 mb-3">
                  Para consultas acima de 15 minutos, a melhor estratégia é:
                </p>
                <ol className="space-y-2 text-slate-700 dark:text-slate-300 list-decimal list-inside">
                  <li>Grave os primeiros 10-15 minutos normalmente</li>
                  <li>Deixe a IA processar essa primeira parte</li>
                  <li>Use o botão <strong>&quot;Adicionar ao texto&quot;</strong> para gravar a continuação</li>
                  <li>A IA vai integrar tudo sem perder nenhuma informação</li>
                </ol>
                <div className="mt-3 p-3 bg-orange-500/5 border border-orange-500/20 rounded-lg">
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Cada trecho é processado com máxima atenção. Gravando em partes menores, a IA mantém a fidelidade e evita omitir detalhes importantes.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Card 5 - Por que isso importa */}
          <div className="relative flex gap-4">
            <div className="flex-shrink-0 z-10">
              <div className="w-16 h-16 rounded-full bg-cyan-500/10 border-2 border-cyan-500 flex items-center justify-center">
                <Mic className="h-7 w-7 text-cyan-500" />
              </div>
            </div>
            <Card className="flex-1 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
              <CardContent className="pt-5 pb-5">
                <h3 className="text-lg font-semibold text-cyan-600 dark:text-cyan-400 mb-3">
                  5. Por que seguir essas dicas?
                </h3>
                <p className="text-slate-700 dark:text-slate-300 mb-3">
                  A inteligência artificial funciona melhor com entradas organizadas e objetivas. Quando a gravação é clara e no tempo recomendado:
                </p>
                <ul className="space-y-2 text-slate-700 dark:text-slate-300">
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-cyan-500 mt-0.5 flex-shrink-0" />
                    A transcrição fica mais <strong>fiel</strong> ao que foi falado
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-cyan-500 mt-0.5 flex-shrink-0" />
                    Termos técnicos e nomes de medicamentos são <strong>identificados corretamente</strong>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-cyan-500 mt-0.5 flex-shrink-0" />
                    Nenhum detalhe importante é <strong>omitido ou resumido</strong>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-cyan-500 mt-0.5 flex-shrink-0" />
                    A evolução final fica <strong>completa e profissional</strong>
                  </li>
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Botão voltar */}
        <div className="flex justify-center mt-10">
          <Link href="/dashboard/new-evolution">
            <button className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors">
              Entendi, vamos gravar!
            </button>
          </Link>
        </div>
      </div>
    </div>
  );
}
