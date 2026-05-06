"use client";

/**
 * Lista legada — o menu global do dashboard vive em `DashboardPagesMenu` e em
 * `src/lib/dashboard-nav-pages.ts`. Ao alterar rotas do dashboard, atualize esse ficheiro.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileText, Users, History, Settings, MessageSquareText } from "lucide-react";

export function Sidebar() {
  const pathname = usePathname();

  const menuItems = [
    {
      label: "Nova Evolução",
      href: "/dashboard/new-evolution",
      icon: FileText,
    },
    {
      label: "Meus Pacientes",
      href: "/dashboard/patients",
      icon: Users,
    },
    {
      label: "Histórico",
      href: "/dashboard/patients",
      icon: History,
    },
    {
      label: "Meu Perfil",
      href: "/dashboard/profile",
      icon: Settings,
    },
    {
      label: "Suporte",
      href: "/dashboard/suporte",
      icon: MessageSquareText,
    },
  ];

  return (
    <div className="w-64 bg-slate-100 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 h-screen flex flex-col">
      {/* Logo */}
      <div className="p-6 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-bold text-blue-600 dark:text-blue-400">AI.Evolui</h1>
      </div>

      {/* Menu */}
      <nav className="flex-1 p-4">
        <ul className="space-y-2">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                    isActive
                      ? "bg-blue-600 text-white font-medium"
                      : "text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

