"use client";

import Link from "next/link";
import { ArrowLeft, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const IPHONE_VIDEO_SRC = "/videos/tutorials/iphone.mp4";

export default function DashboardInstalarIphonePage() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto max-w-2xl">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mb-6 gap-1.5 text-slate-600 dark:text-slate-400"
          asChild
        >
          <Link href="/dashboard">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Voltar ao dashboard
          </Link>
        </Button>

        <Card className="border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-slate-100">
              <Smartphone className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden />
              Instalar no iPhone (tela inicial)
            </CardTitle>
            <CardDescription>
              No iOS, os lembretes push só funcionam com o AI.Evolui instalado na tela inicial.
              Assista ao passo a passo e volte para ativar as notificações.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-black dark:border-slate-700">
              <video
                src={IPHONE_VIDEO_SRC}
                className="aspect-video w-full object-contain"
                controls
                playsInline
                preload="metadata"
              />
            </div>
            <Button
              type="button"
              className="w-full bg-indigo-600 font-semibold text-white hover:bg-indigo-700"
              asChild
            >
              <Link href="/dashboard">Concluí — voltar e ativar lembretes</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
