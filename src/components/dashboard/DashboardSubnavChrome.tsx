"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { DashboardPagesMenu } from "@/components/dashboard/DashboardPagesMenu";

function isDashboardRoot(pathname: string | null): boolean {
  if (!pathname) return false;
  return pathname === "/dashboard" || pathname === "/dashboard/";
}

export function DashboardSubnavChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  if (isDashboardRoot(pathname)) {
    return <>{children}</>;
  }

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-slate-200/90 bg-slate-50/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95">
        <div className="container mx-auto max-w-7xl px-4 py-3">
          <div className="flex w-full min-w-0 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Button variant="ghost" size="sm" className="-ml-2 h-9 shrink-0 px-2 text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white" asChild>
                <Link href="/dashboard">
                  <ArrowLeft className="mr-2 h-4 w-4 shrink-0" aria-hidden />
                  Voltar
                </Link>
              </Button>
              <DashboardPagesMenu />
            </div>
            <div className="shrink-0">
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>
      {children}
    </>
  );
}
