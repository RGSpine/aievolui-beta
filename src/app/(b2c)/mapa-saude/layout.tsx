import type { ReactNode } from "react";
import { PatientPhotoBackground } from "@/components/b2c/PatientPhotoBackground";

/**
 * Layout do Mapa de Saúde (dashboard B2C do paciente).
 * Independente do chrome clínico em `(b2b)/dashboard`.
 */
export default function MapaSaudeLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PatientPhotoBackground />
      <div data-b2c-surface="mapa-saude" className="relative z-10">
        {children}
      </div>
    </>
  );
}
