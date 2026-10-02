"use client";

import Link from "next/link";
import { Mic, Clock, Volume2, FileText, Layers, AlertTriangle, CheckCircle, Lightbulb } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export default function RecordingTipsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground py-8 px-4">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-10">
          <div className="text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 border border-primary/20 mb-4">
              <Lightbulb className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-3xl font-bold text-foreground mb-2">
              Dicas para a melhor gravação
            </h1>
            <p className="text-muted-foreground max-w-lg mx-auto">
              Siga estas orientações para que a IA gere evoluções com a máxima qualidade e fidelidade.
            </p>
          </div>
        </div>

        {/* ===== FLUXOGRAMA VISUAL ===== */}

        {/* Passo 1 - Tempo */}
        <div className="relative">
          {/* Linha conectora */}
          <div className="absolute left-8 top-16 bottom-0 w-0.5 bg-gradient-to-b from-primary via-success via-clinical to-destructive hidden md:block" />

          {/* Card 1 - Tempo ideal */}
          <div className="relative flex gap-4 mb-6">
            <div className="flex-shrink-0 z-10">
              <div className="w-16 h-16 rounded-full bg-primary/10 border-2 border-primary flex items-center justify-center">
                <Clock className="h-7 w-7 text-primary" />
              </div>
            </div>
            <Card className="flex-1 bg-card border-border">
              <CardContent className="pt-5 pb-5">
                <h3 className="text-lg font-semibold text-primary dark:text-primary mb-3">
                  1. Tempo de gravação
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-3 p-2.5 bg-success/5 border border-success/20 rounded-lg">
                    <CheckCircle className="h-5 w-5 text-success flex-shrink-0" />
                    <span className="text-foreground/90">
                      <strong className="text-success dark:text-success">Ideal:</strong> até 15 minutos por gravação
                    </span>
                  </div>
                  <div className="flex items-center gap-3 rounded-lg border border-success/20 bg-clinical/5 p-2.5">
                    <AlertTriangle className="h-5 w-5 shrink-0 text-success dark:text-success" />
                    <span className="text-foreground/90">
                      <strong className="text-success">Aceitável:</strong> até 25 minutos
                    </span>
                  </div>
                  <div className="flex items-center gap-3 p-2.5 bg-destructive/5 border border-destructive/20 rounded-lg">
                    <AlertTriangle className="h-5 w-5 text-destructive flex-shrink-0" />
                    <span className="text-foreground/90">
                      <strong className="text-destructive dark:text-destructive">Evite:</strong> acima de 25 minutos sem pausar
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Card 2 - Ambiente */}
          <div className="relative flex gap-4 mb-6">
            <div className="flex-shrink-0 z-10">
              <div className="w-16 h-16 rounded-full bg-success/10 border-2 border-success flex items-center justify-center">
                <Volume2 className="h-7 w-7 text-success" />
              </div>
            </div>
            <Card className="flex-1 bg-card border-border">
              <CardContent className="pt-5 pb-5">
                <h3 className="text-lg font-semibold text-success dark:text-success mb-3">
                  2. Ambiente e clareza
                </h3>
                <ul className="space-y-2 text-foreground/90">
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-success mt-1 flex-shrink-0" />
                    <span>Grave em um ambiente <strong>silencioso</strong>, sem conversas paralelas ou ruídos de fundo</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-success mt-1 flex-shrink-0" />
                    <span>Mantenha o celular ou computador <strong>próximo</strong> de quem está falando</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-success mt-1 flex-shrink-0" />
                    <span>Fale com <strong>clareza</strong>, especialmente nomes de medicamentos, diagnósticos e valores numéricos</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-success mt-1 flex-shrink-0" />
                    <span>Evite falar <strong>simultaneamente</strong> com o paciente durante a gravação</span>
                  </li>
                </ul>
              </CardContent>
            </Card>
          </div>

          {/* Card 3 - Exames */}
          <div className="relative flex gap-4 mb-6">
            <div className="flex-shrink-0 z-10">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-clinical bg-clinical/10">
                <FileText className="h-7 w-7 text-success" />
              </div>
            </div>
            <Card className="flex-1 bg-card border-border">
              <CardContent className="pt-5 pb-5">
                <h3 className="mb-3 text-lg font-semibold text-success">
                  3. Anexando exames
                </h3>
                <ul className="space-y-2 text-foreground/90">
                  <li className="flex items-start gap-2">
                    <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    <strong>Anexe os exames antes de gravar</strong> para que a IA considere tudo junto
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    Se for anexar exames, prefira gravações mais curtas (até 15 minutos)
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                    Você pode anexar até <strong>3 arquivos</strong> (PDF ou imagem)
                  </li>
                </ul>
              </CardContent>
            </Card>
          </div>

          {/* Card 4 - Consultas longas */}
          <div className="relative flex gap-4 mb-6">
            <div className="flex-shrink-0 z-10">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-success bg-success/10">
                <Layers className="h-7 w-7 text-success" />
              </div>
            </div>
            <Card className="flex-1 bg-card border-border">
              <CardContent className="pt-5 pb-5">
                <h3 className="mb-3 text-lg font-semibold text-success">
                  4. Consultas longas? Grave em partes!
                </h3>
                <p className="text-foreground/90 mb-3">
                  Para consultas acima de 15 minutos, a melhor estratégia é:
                </p>
                <ol className="space-y-2 text-foreground/90 list-decimal list-inside">
                  <li>Grave os primeiros 10-15 minutos normalmente</li>
                  <li>Deixe a IA processar essa primeira parte</li>
                  <li>Use o botão <strong>&quot;Adicionar ao texto&quot;</strong> para gravar a continuação</li>
                  <li>A IA vai integrar tudo sem perder nenhuma informação</li>
                </ol>
                <div className="mt-3 rounded-lg border border-success/20 bg-success/5 p-3">
                  <p className="text-sm text-muted-foreground">
                    Cada trecho é processado com máxima atenção. Gravando em partes menores, a IA mantém a fidelidade e evita omitir detalhes importantes.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Card 5 - Por que isso importa */}
          <div className="relative flex gap-4">
            <div className="flex-shrink-0 z-10">
              <div className="w-16 h-16 rounded-full bg-clinical/10 border-2 border-clinical flex items-center justify-center">
                <Mic className="h-7 w-7 text-clinical" />
              </div>
            </div>
            <Card className="flex-1 bg-card border-border">
              <CardContent className="pt-5 pb-5">
                <h3 className="text-lg font-semibold text-clinical mb-3">
                  5. Por que seguir essas dicas?
                </h3>
                <p className="text-foreground/90 mb-3">
                  A inteligência artificial funciona melhor com entradas organizadas e objetivas. Quando a gravação é clara e no tempo recomendado:
                </p>
                <ul className="space-y-2 text-foreground/90">
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-clinical mt-0.5 flex-shrink-0" />
                    A transcrição fica mais <strong>fiel</strong> ao que foi falado
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-clinical mt-0.5 flex-shrink-0" />
                    Termos técnicos e nomes de medicamentos são <strong>identificados corretamente</strong>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-clinical mt-0.5 flex-shrink-0" />
                    Nenhum detalhe importante é <strong>omitido ou resumido</strong>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-clinical mt-0.5 flex-shrink-0" />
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
            <button className="px-6 py-3 bg-primary hover:bg-primary/90 rounded-lg font-medium transition-colors">
              Entendi, vamos gravar!
            </button>
          </Link>
        </div>
      </div>
    </div>
  );
}
