"use client";

import Link from "next/link";
import { ArrowLeft, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DASHBOARD_HOME_LINK_LABELS } from "@/lib/dashboard-nav-pages";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const IPHONE_VIDEO_SRC = "/videos/tutorials/iphone.mp4";

export default function DashboardInstalarIphonePage() {
  return (
    <div className="min-h-screen bg-background px-4 py-8 text-foreground ">
      <div className="mx-auto max-w-2xl">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mb-6 gap-1.5 text-muted-foreground"
          asChild
        >
          <Link href="/dashboard">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            {DASHBOARD_HOME_LINK_LABELS.voltarAo}
          </Link>
        </Button>

        <Card className="border-border bg-card dark:bg-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-foreground">
              <Smartphone className="h-5 w-5 text-clinical dark:text-clinical" aria-hidden />
              Instalar no iPhone (tela inicial)
            </CardTitle>
            <CardDescription>
              No iOS, os lembretes push só funcionam com o AI.Evolui instalado na tela inicial.
              Assista ao passo a passo e volte para ativar as notificações.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="overflow-hidden rounded-lg border border-border bg-black ">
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
              className="w-full bg-clinical font-semibold hover:bg-clinical/90"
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
