import type { ReactNode } from "react";
import { PatientPhotoBackground } from "@/components/b2c/PatientPhotoBackground";

/** Shell alinhado ao layout de auth do profissional (azul/branco). */
export default function PacienteLoginLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen">
      <PatientPhotoBackground />
      <div className="relative z-10 flex min-h-screen items-center justify-center px-4 py-12 safe-area-pt safe-area-pb">
        <div className="w-full max-w-3xl rounded-2xl border border-border bg-card p-8 shadow-[var(--shadow-elevation-3)]">
          {children}
        </div>
      </div>
    </div>
  );
}
