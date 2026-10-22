"use client";

import { useServerInsertedHTML } from "next/navigation";
import { CLINICAL_THEME_BOOTSTRAP_SCRIPT } from "@/lib/clinical-theme";

/**
 * O mesmo script de tema de antes, inserido só no HTML do servidor.
 * No cliente o componente não renderiza <script>, então o React 19
 * não dispara o erro de script ao navegar.
 */
export function ClinicalThemeBootstrap() {
  useServerInsertedHTML(() => (
    <script
      dangerouslySetInnerHTML={{ __html: CLINICAL_THEME_BOOTSTRAP_SCRIPT }}
    />
  ));
  return null;
}
