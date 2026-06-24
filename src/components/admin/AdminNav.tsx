"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, Users, LineChart } from "lucide-react";
import { cn } from "@/lib/utils";

const ADMIN_TABS = [
  { href: "/admin", label: "Usuários", icon: Users, exact: true },
  { href: "/admin/crm", label: "CRM", icon: LineChart, exact: false },
] as const;

export function AdminNav() {
  const pathname = usePathname();

  return (
    <div className="mb-8 space-y-4">
      <div className="flex items-center gap-3">
        <Shield className="h-8 w-8 text-blue-500 shrink-0" />
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Painel Administrativo
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Gestão de usuários e Customer Success (Camada B)
          </p>
        </div>
      </div>

      <nav className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-px">
        {ADMIN_TABS.map((tab) => {
          const active = tab.exact
            ? pathname === tab.href
            : pathname.startsWith(tab.href);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                "inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors",
                active
                  ? "border-blue-500 text-blue-600 dark:text-blue-400"
                  : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200",
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
