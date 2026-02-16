"use client";

import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
      <div className="fixed top-4 right-4 z-50">
        <ThemeToggle />
      </div>
      {children}
      <Toaster position="top-right" richColors />
    </ThemeProvider>
  );
}

