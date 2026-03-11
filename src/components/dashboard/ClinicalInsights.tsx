"use client";

import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  ResponsiveContainer, 
  Cell,
  Tooltip,
  LabelList
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ShareButton } from "@/components/ui/ShareButton";
import { Stethoscope, TrendingUp, Tag } from "lucide-react";
import { useTheme } from "next-themes";

interface TagCount {
  tag: string;
  count: number;
}

interface ClinicalInsightsProps {
  topTags: TagCount[];
  totalTags: number;
  mostFrequentTag: string | null;
  /** URL para compartilhar (ex: link da página de estatísticas). Se não passado, usa a URL atual. */
  shareUrl?: string;
}

export function ClinicalInsights({ 
  topTags, 
  totalTags, 
  mostFrequentTag,
  shareUrl 
}: ClinicalInsightsProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const chartColors = {
    grid: isDark ? "#334155" : "#e2e8f0",
    axisStroke: isDark ? "#64748b" : "#94a3b8",
    tickFill: isDark ? "#94a3b8" : "#475569",
    tickLine: isDark ? "#475569" : "#cbd5e1",
    yTickFill: isDark ? "#e2e8f0" : "#334155",
    tooltipBg: isDark ? "#1e293b" : "#ffffff",
    tooltipBorder: isDark ? "#334155" : "#e2e8f0",
    tooltipText: isDark ? "#f1f5f9" : "#1e293b",
    tooltipLabel: isDark ? "#94a3b8" : "#64748b",
    labelFill: isDark ? "#94a3b8" : "#475569",
  };

  // Se não houver dados, mostrar estado vazio
  if (topTags.length === 0) {
    return (
      <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
        <CardHeader>
          <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Stethoscope className="h-5 w-5 text-teal-500" />
            Perfil Clínico
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-12">
            <Tag className="h-12 w-12 mx-auto text-slate-600 mb-4" />
            <p className="text-slate-600 dark:text-slate-400 mb-2">
              Ainda não há dados clínicos suficientes
            </p>
            <p className="text-sm text-slate-500">
              Continue registrando evoluções para visualizar seu perfil clínico
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Preparar dados para o gráfico horizontal
  const chartData = topTags.map((item, index) => ({
    name: item.tag,
    value: item.count,
    fill: getBarColor(index),
  }));

  // Calcular máximo para escala
  const maxValue = Math.max(...topTags.map(t => t.count));

  const shareTitle = "Perfil Clínico - AI.Evolui";
  const shareText = [
    mostFrequentTag && `Foco principal: ${mostFrequentTag}`,
    topTags.length > 0 && `Top áreas: ${topTags.slice(0, 5).map((t) => `${t.tag} (${t.count})`).join(", ")}`,
    `Total de registros: ${totalTags}`,
  ].filter(Boolean).join("\n");

  return (
    <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Stethoscope className="h-5 w-5 text-teal-500" />
            Perfil Clínico
          </CardTitle>
          <ShareButton title={shareTitle} url={shareUrl} text={shareText} />
        </div>
      </CardHeader>
      <CardContent>
        {/* Card de Resumo - Foco Principal */}
        {mostFrequentTag && (
          <div className="mb-6 p-4 bg-gradient-to-r from-teal-500/20 to-cyan-500/10 rounded-lg border border-teal-500/30">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-teal-500/20 rounded-lg">
                <TrendingUp className="h-5 w-5 text-teal-400" />
              </div>
              <div>
                <p className="text-sm text-teal-600 dark:text-teal-300">Seu foco principal este mês</p>
                <p className="text-xl font-bold text-slate-900 dark:text-white">{mostFrequentTag}</p>
              </div>
            </div>
          </div>
        )}

        {/* Gráfico de Barras Horizontais */}
        <div className="mb-4">
          <h4 className="text-sm font-medium text-slate-600 dark:text-slate-400 mb-4">
            Top 5 - Áreas de Atuação
          </h4>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={chartData}
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
              >
                <XAxis 
                  type="number" 
                  stroke={chartColors.axisStroke}
                  tick={{ fill: chartColors.tickFill, fontSize: 12 }}
                  tickLine={{ stroke: chartColors.tickLine }}
                  axisLine={{ stroke: chartColors.grid }}
                  domain={[0, maxValue + Math.ceil(maxValue * 0.1)]}
                />
                <YAxis 
                  type="category" 
                  dataKey="name"
                  stroke={chartColors.axisStroke}
                  tick={{ fill: chartColors.yTickFill, fontSize: 13 }}
                  tickLine={false}
                  axisLine={false}
                  width={120}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: chartColors.tooltipBg,
                    border: `1px solid ${chartColors.tooltipBorder}`,
                    borderRadius: '8px',
                    color: chartColors.tooltipText,
                  }}
                  labelStyle={{ color: chartColors.tooltipLabel, fontWeight: 'bold' }}
                  formatter={(value) => [`${value} atendimentos`, 'Quantidade']}
                />
                <Bar 
                  dataKey="value" 
                  radius={[0, 6, 6, 0]}
                  barSize={32}
                >
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                  <LabelList 
                    dataKey="value" 
                    position="right" 
                    fill={chartColors.labelFill}
                    fontSize={12}
                    fontWeight="bold"
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Total de Tags */}
        <div className="flex items-center justify-between p-3 bg-slate-100 dark:bg-slate-800/50 rounded-lg">
          <div className="flex items-center gap-2">
            <Tag className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span className="text-sm text-slate-600 dark:text-slate-400">Total de registros clínicos</span>
          </div>
          <span className="text-lg font-semibold text-slate-900 dark:text-white">{totalTags}</span>
        </div>
      </CardContent>
    </Card>
  );
}

// Função para gerar cores das barras (gradiente de azul/teal)
function getBarColor(index: number): string {
  const colors = [
    '#14b8a6', // teal-500 (mais frequente)
    '#0ea5e9', // sky-500
    '#3b82f6', // blue-500
    '#6366f1', // indigo-500
    '#8b5cf6', // violet-500
  ];
  return colors[index] || colors[colors.length - 1];
}
