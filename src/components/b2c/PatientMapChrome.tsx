"use client";

import type { ReactNode } from "react";
import { DashboardSidebarProvider, useDashboardSidebar } from "@/components/dashboard/DashboardSidebarProvider";
import { DashboardSidebarToggle } from "@/components/dashboard/DashboardSidebarToggle";
import { PATIENT_MAP_SIDEBAR_PINNED_KEY } from "@/lib/dashboard-sidebar-preference";
import {
  PatientMapSidebar,
  PatientMapSidebarPresence,
} from "@/components/b2c/PatientMapSidebar";

function PatientMapShell({ children }: { children: ReactNode }) {
  const { mounted, pinned, overlayOpen, closeOverlay } = useDashboardSidebar();
  const showDocked = !mounted || pinned;
  const showOverlay = mounted && !pinned && overlayOpen;

  return (
    <div className="flex items-start">
      {showDocked ? <PatientMapSidebar variant="docked" onNavigate={closeOverlay} /> : null}
      <PatientMapSidebarPresence open={showOverlay} onClose={closeOverlay} />
      <div className="min-w-0 flex-1">
        <div className="sticky top-16 z-30 flex justify-end px-4 py-2">
          <DashboardSidebarToggle className="!h-11 !min-h-11 !border-[#1d6fb8]/25 !bg-white !px-4 !text-sm !font-semibold !text-[#1d6fb8] !shadow-[0_8px_22px_rgba(12,18,34,0.32)] hover:!bg-white hover:!text-[#1d6fb8]" />
        </div>
        {children}
      </div>
    </div>
  );
}

/** Menu lateral do mapa logado: fixo, flutuante ou oculto — mesma lógica do profissional. */
export function PatientMapChrome({ children }: { children: ReactNode }) {
  return (
    <DashboardSidebarProvider storageKey={PATIENT_MAP_SIDEBAR_PINNED_KEY}>
      <PatientMapShell>{children}</PatientMapShell>
    </DashboardSidebarProvider>
  );
}
