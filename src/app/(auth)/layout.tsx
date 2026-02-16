import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen bg-slate-100 dark:bg-slate-950">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(37,99,235,0.22),transparent_60%)]" />
      <div className="flex min-h-screen items-center justify-center px-4 py-12">
        <div className="relative w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/50 p-8 shadow-2xl">
          {children}
        </div>
      </div>
    </div>
  );
}
