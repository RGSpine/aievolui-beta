"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { ConsentGate } from "@/components/b2c/ConsentGate";
import { HealthPrivacyPanel } from "@/components/b2c/HealthPrivacyPanel";
import { CONSENT_TEXTS } from "@/lib/b2c/consent-rules";

type ConsentStatus = {
  purpose: string;
  granted: boolean;
  grantedAt: string | null;
};

type ConsentInitial = {
  complete: boolean;
  missingRequired: string[];
  statuses: ConsentStatus[];
  documentVersion: string;
  texts?: typeof CONSENT_TEXTS;
};

type ProfileOption = {
  id: string;
  name: string;
  isPrimary: boolean;
};

/**
 * Página de Privacidade do Mapa de Saúde (LGPD art. 8º e art. 18):
 * consentimentos por finalidade + direitos do titular (exportar/excluir).
 */
export function HealthPrivacyPage({
  profiles,
  activeProfileId,
  accountEmail,
  consentInitial,
}: {
  profiles: ProfileOption[];
  activeProfileId: string;
  accountEmail: string | null;
  consentInitial: ConsentInitial | null;
}) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 pb-8">
      <header className="rounded-2xl border border-white/80 bg-card px-4 py-5 shadow-[var(--shadow-elevation-2)] ring-1 ring-white/70 dark:border-border dark:ring-0 sm:px-6">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
          Mapa de saúde
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-foreground">Privacidade</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Gerencie suas autorizações, baixe uma cópia dos seus dados ou exclua o
          que não quiser mais guardar. Para trocar o perfil em uso, vá em{" "}
          <Link href="/mapa-saude/perfil" className="font-medium text-primary underline-offset-2 hover:underline">
            Meu perfil
          </Link>
          .
        </p>
      </header>

      <ConsentGate mode="manage" initial={consentInitial} />

      <HealthPrivacyPanel
        profiles={profiles}
        activeProfileId={activeProfileId}
        accountEmail={accountEmail}
      />
    </div>
  );
}
