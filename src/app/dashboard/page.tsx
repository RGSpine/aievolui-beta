import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Users, Plus, Activity } from "lucide-react";

export default function DashboardPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-slate-100 mb-2">
            AI.Evolui Dashboard
          </h1>
          <p className="text-slate-400">
            Sistema inteligente para criação de evoluções médicas
          </p>
        </div>

        <div className="flex flex-col gap-6 max-w-2xl">
          {/* Card Nova Evolução - Destaque no Topo */}
          <Card className="hover:shadow-lg transition-shadow bg-slate-900 border-slate-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-slate-100">
                <FileText className="w-5 h-5" />
                Nova Evolução
              </CardTitle>
              <CardDescription className="text-slate-400">
                Crie uma nova evolução médica usando reconhecimento de voz e IA
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/new-evolution">
                <Button className="w-full bg-sky-500 hover:bg-sky-600 text-white h-16 text-lg font-semibold shadow-lg hover:shadow-xl transition-all">
                  <Plus className="w-5 h-5 mr-2" />
                  Criar Evolução
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Card Pacientes - Meio */}
          <Card className="hover:shadow-lg transition-shadow bg-slate-900 border-slate-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-slate-100">
                <Users className="w-5 h-5" />
                Pacientes
              </CardTitle>
              <CardDescription className="text-slate-400">
                Visualize histórico de evoluções dos pacientes
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link href="/dashboard/patients">
                <Button className="w-full bg-sky-500 hover:bg-sky-600 text-white">
                  Ver Todos
                </Button>
              </Link>
            </CardContent>
          </Card>

          {/* Card Estatísticas - Base */}
          <Card className="hover:shadow-lg transition-shadow bg-slate-900 border-slate-800">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-slate-100">
                <Activity className="w-5 h-5" />
                Estatísticas
              </CardTitle>
              <CardDescription className="text-slate-400">
                Visualize métricas e relatórios do sistema
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-slate-400">Total de Evoluções</span>
                  <span className="font-semibold text-slate-100">0</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-slate-400">Pacientes Cadastrados</span>
                  <span className="font-semibold text-slate-100">0</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
