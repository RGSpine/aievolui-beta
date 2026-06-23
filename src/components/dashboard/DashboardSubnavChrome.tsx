"use client";

import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { DashboardPagesMenu } from "@/components/dashboard/DashboardPagesMenu";
import { AccessSessionGuard } from "@/components/auth/AccessSessionGuard";

function isDashboardRoot(pathname: string | null): boolean {
  if (!pathname) return false;
  return pathname === "/dashboard" || pathname === "/dashboard/";
}

export function DashboardSubnavChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  if (isDashboardRoot(pathname)) {
    return <AccessSessionGuard>{children}</AccessSessionGuard>;
  }

  const handleBack = () => {
    // Volta para a página anterior; se não houver histórico (acesso direto), cai no dashboard.
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/dashboard");
    }
  };

  return (
    <AccessSessionGuard>
      <>
        <header className="sticky top-0 z-50 border-b border-slate-200/90 bg-slate-50/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95">
        <div className="container mx-auto max-w-7xl px-4 py-3">
          <div className="flex w-full min-w-0 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleBack}
                aria-label="Voltar para a página anterior"
                className="-ml-2 h-9 shrink-0 px-2 text-slate-700 hover:text-slate-900 dark:text-slate-200 dark:hover:text-white"
              >
                <ArrowLeft className="mr-2 h-4 w-4 shrink-0" aria-hidden />
                Voltar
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
    </AccessSessionGuard>
  );
}
