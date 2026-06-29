"use client";

import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence } from "motion/react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { DashboardPagesMenu } from "@/components/dashboard/DashboardPagesMenu";
import {
  DashboardDesktopSidebar,
  DashboardSidebarOverlayBackdrop,
} from "@/components/dashboard/DashboardDesktopSidebar";
import { DashboardSidebarProvider, useDashboardSidebar } from "@/components/dashboard/DashboardSidebarProvider";
import { DashboardSidebarToggle } from "@/components/dashboard/DashboardSidebarToggle";
import { getDashboardNavPageTitle } from "@/lib/dashboard-nav-pages";
import { AccessSessionGuard } from "@/components/auth/AccessSessionGuard";

function isDashboardRoot(pathname: string | null): boolean {
  if (!pathname) return false;
  return pathname === "/dashboard" || pathname === "/dashboard/";
}

function DashboardChromeToolbar({ className }: { className?: string }) {
  return (
    <div className={className}>
      <DashboardSidebarToggle className="hidden lg:inline-flex" />
      <ThemeToggle />
    </div>
  );
}

function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { mounted, pinned, overlayOpen, isVisible, closeOverlay } = useDashboardSidebar();
  const isRoot = isDashboardRoot(pathname);

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/dashboard");
    }
  };

  const showDockedSidebar = !mounted || pinned;
  const showOverlaySidebar = mounted && !pinned && overlayOpen;

  return (
    <AccessSessionGuard>
      <div className="flex min-h-screen bg-background">
        {showDockedSidebar ? <DashboardDesktopSidebar variant="docked" /> : null}

        <DashboardSidebarOverlayBackdrop open={showOverlaySidebar} onClose={closeOverlay} />
        <AnimatePresence>
          {showOverlaySidebar ? (
            <DashboardDesktopSidebar
              key="overlay-sidebar"
              variant="overlay"
              onClose={closeOverlay}
            />
          ) : null}
        </AnimatePresence>

        <div className="flex min-w-0 flex-1 flex-col">
          {isRoot ? (
            <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex justify-end gap-2 p-4 safe-area-pt">
              <DashboardChromeToolbar className="pointer-events-auto flex items-center gap-2" />
            </div>
          ) : (
            <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-md safe-area-pt">
              <div className="container mx-auto max-w-7xl px-4 py-3">
                <div className="flex w-full min-w-0 items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleBack}
                      aria-label="Voltar para a página anterior"
                      className="-ml-2 h-9 shrink-0 px-2 text-foreground lg:hidden"
                    >
                      <ArrowLeft className="mr-2 h-4 w-4 shrink-0" aria-hidden />
                      Voltar
                    </Button>
                    <div className="lg:hidden">
                      <DashboardPagesMenu />
                    </div>
                    <p className="hidden text-lg font-bold text-foreground lg:block">
                      {getDashboardNavPageTitle(pathname ?? "")}
                    </p>
                  </div>
                  <DashboardChromeToolbar className="flex shrink-0 items-center gap-2" />
                </div>
              </div>
            </header>
          )}

          {children}
        </div>
      </div>
    </AccessSessionGuard>
  );
}

export function DashboardSubnavChrome({ children }: { children: React.ReactNode }) {
  return (
    <DashboardSidebarProvider>
      <DashboardShell>{children}</DashboardShell>
    </DashboardSidebarProvider>
  );
}
