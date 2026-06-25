"use client";

import { usePathname } from "next/navigation";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { PwaRegister } from "@/components/pwa/PwaRegister";
import { PushNotificationPrompt } from "@/components/pwa/PushNotificationPrompt";
import { PwaInstallProvider } from "@/components/pwa/PwaInstallProvider";

/** Rotas `/dashboard/...` (exceto a raiz) usam o tema na barra do `DashboardSubnavChrome` — evita duplicar e ficar atrás do sticky header. */
function useShowFloatingThemeToggle(): boolean {
  const pathname = usePathname();
  if (!pathname) return true;
  if (pathname === "/dashboard" || pathname === "/dashboard/") return true;
  if (pathname.startsWith("/dashboard")) return false;
  return true;
}

function FloatingThemeToggle() {
  const show = useShowFloatingThemeToggle();
  if (!show) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex justify-end p-4">
      <div className="pointer-events-auto">
        <ThemeToggle />
      </div>
    </div>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey="theme">
      <PwaInstallProvider>
        <PwaRegister />
        <PushNotificationPrompt />
        <FloatingThemeToggle />
        {children}
        <Toaster position="top-right" richColors />
      </PwaInstallProvider>
    </ThemeProvider>
  );
}

