/** Preferência local: menu lateral fixo visível no desktop (≥1024px). */
export const DASHBOARD_SIDEBAR_PINNED_KEY = "clinical-dashboard-sidebar-pinned";

export function readDashboardSidebarPinned(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = localStorage.getItem(DASHBOARD_SIDEBAR_PINNED_KEY);
    if (raw === "0") return false;
    return true;
  } catch {
    return true;
  }
}

export function writeDashboardSidebarPinned(pinned: boolean): void {
  try {
    localStorage.setItem(DASHBOARD_SIDEBAR_PINNED_KEY, pinned ? "1" : "0");
  } catch {
    /* ignore */
  }
}
