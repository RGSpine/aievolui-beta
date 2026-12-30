"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, Users, LineChart, Megaphone, ScrollText, Star } from "lucide-react";
import { cn } from "@/lib/utils";

const ADMIN_TABS = [
  { href: "/admin", label: "Usuários", icon: Users, exact: true },
  { href: "/admin/crm", label: "CRM", icon: LineChart, exact: false },
  { href: "/admin/marketing", label: "Marketing", icon: Megaphone, exact: false },
  { href: "/admin/prova-social", label: "Prova social", icon: Star, exact: false },
  { href: "/admin/auditoria", label: "Auditoria", icon: ScrollText, exact: false },
] as const;

export function AdminNav() {
  const pathname = usePathname();

  return (
    <div className="mb-8 space-y-4">
      <div className="flex items-center gap-3">
        <Shield className="h-8 w-8 shrink-0 text-primary" />
        <div>
          <h1 className="text-2xl font-bold text-foreground">Painel Administrativo</h1>
          <p className="text-sm text-muted-foreground">
            Gestão de usuários, Customer Success (Camada B) e Marketing
          </p>
        </div>
      </div>

      <nav className="flex gap-2 border-b border-border pb-px">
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
                "-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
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
