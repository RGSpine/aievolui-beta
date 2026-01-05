"use client";

import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-5xl font-bold text-blue-400 mb-4">
            EvoluAI
          </h1>
          <p className="text-xl text-slate-400">
            Sistema inteligente para criação de evoluções clínicas
          </p>
        </div>

        {/* Card Principal */}
        <div className="bg-slate-900 rounded-2xl shadow-2xl p-8 md:p-12 border border-slate-800">
          <div className="space-y-6">
            {/* Botão Principal */}
            <Link
              href="/dashboard/new-evolution"
              className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-slate-800 border-2 border-slate-700 rounded-lg hover:bg-slate-700 hover:border-blue-500 transition-all font-medium text-white shadow-lg"
            >
              Evoluir com um áudio
            </Link>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center mt-8 text-slate-500 text-sm">
          <p>Simplifique a criação de evoluções clínicas com IA</p>
        </div>
      </div>
    </div>
  );
}
