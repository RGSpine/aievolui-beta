"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { triggerEvolutionPdfDownload } from "@/lib/evolution-pdf-download";

/**
 * Baixa o PDF da evolução recém-gerada na ficha do paciente.
 * A Nova Evolução navega para `/dashboard/patients/<id>?downloadEvolutionPdf=<id>`;
 * o download é disparado durante a navegação (gesto do utilizador), que o iOS/Safari aceitam.
 * `/evolutions/[id]/pdf` responde com `Content-Disposition: attachment` e o nome oficial.
 */
export function PatientEvolutionPdfAutoDownload() {
  const searchParams = useSearchParams();
  const evolutionId = searchParams.get("downloadEvolutionPdf");

  useEffect(() => {
    if (!evolutionId) return;

    triggerEvolutionPdfDownload(`/evolutions/${encodeURIComponent(evolutionId)}/pdf`);

    // Limpa a URL: um refresh ou "voltar" não deve baixar de novo.
    const url = new URL(window.location.href);
    url.searchParams.delete("downloadEvolutionPdf");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [evolutionId]);

  return null;
}
