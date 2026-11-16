import Link from "next/link";
import {
  Activity,
  CalendarCheck,
  CalendarClock,
  GitBranch,
  MessageCircle,
  Mic,
  NotebookPen,
  Sparkles,
  Stethoscope,
  UserRound,
  Link2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { PATIENT_MAP_SECTIONS, type PatientMapSectionSlug } from "@/lib/b2c/patient-map-sections";
import { relationshipLabel } from "@/lib/b2c/active-profile";

const SECTION_ICONS: Record<PatientMapSectionSlug, LucideIcon> = {
  captar: Mic,
  estado: Sparkles,
  hoje: Activity,
  cronograma: CalendarCheck,
  relato: NotebookPen,
  agenda: CalendarClock,
  consultas: Stethoscope,
  linha: GitBranch,
  perguntas: MessageCircle,
};

type Props = {
  firstName: string;
  activeProfileName: string;
  relationship: string | null;
  profileComplete: boolean;
  pendingFamilyInvites?: Array<{
    id: string;
    profileName: string;
    ownerName: string;
    relationship: string | null;
  }>;
};

export function HealthMapHome({
  firstName,
  activeProfileName,
  relationship,
  profileComplete,
  pendingFamilyInvites = [],
}: Props) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 pb-8">
      <header className="rounded-2xl border border-white/80 bg-card px-4 py-5 shadow-[var(--shadow-elevation-2)] ring-1 ring-white/70 sm:px-6 sm:py-6 dark:border-border dark:ring-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          Mapa de saúde
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-[1.75rem]">
          Olá, {firstName}
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
          Escolha uma função. Cada uma abre a própria página, com o mesmo
          espaço que você já usava no mapa.
        </p>
        <p className="mt-3 text-xs text-muted-foreground">
          Perfil ativo: {activeProfileName} ({relationshipLabel(relationship)})
        </p>
      </header>

      {!profileComplete ? (
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Complete telefone e nascimento em{" "}
          <Link href="/mapa-saude/perfil" className="font-medium text-primary">
            Meu perfil
          </Link>
          .
        </p>
      ) : null}

      {pendingFamilyInvites.length > 0 ? (
        <div className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Users className="h-4 w-4 text-primary" aria-hidden />
            Convites de cuidado pendentes
          </p>
          <ul className="mt-1.5 space-y-1 text-sm text-muted-foreground">
            {pendingFamilyInvites.map((invite) => (
              <li key={invite.id}>
                {invite.ownerName} convidou você para cuidar de{" "}
                <span className="font-medium text-foreground">
                  {invite.profileName}
                </span>
                .{" "}
                <Link
                  href="/mapa-saude/familia"
                  className="font-medium text-primary underline-offset-2 hover:underline"
                >
                  Ver detalhes
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <ul className="grid gap-3 sm:grid-cols-2">
        {PATIENT_MAP_SECTIONS.map((section) => {
          const Icon = SECTION_ICONS[section.slug];
          return (
            <li key={section.slug}>
              <Link
                href={section.href}
                className="flex h-full min-h-[7.5rem] flex-col rounded-2xl border border-white/80 bg-card p-4 shadow-[var(--shadow-elevation-2)] ring-1 ring-white/70 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-border dark:ring-0"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                  {section.step} · {section.label}
                </span>
                <span className="mt-1 text-base font-semibold text-foreground">
                  {section.title}
                </span>
                <span className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {section.subtitle}
                </span>
              </Link>
            </li>
          );
        })}
        <li>
          <Link
            href="/mapa-saude/perfil"
            className="flex h-full min-h-[7.5rem] flex-col rounded-2xl border border-white/80 bg-card p-4 shadow-[var(--shadow-elevation-2)] ring-1 ring-white/70 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-border dark:ring-0"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <UserRound className="h-5 w-5" aria-hidden />
            </span>
            <span className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              Conta
            </span>
            <span className="mt-1 text-base font-semibold text-foreground">
              Meu perfil
            </span>
            <span className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Dados, convênio, tratamentos em andamento e dependentes.
            </span>
          </Link>
        </li>
        <li>
          <Link
            href="/mapa-saude/vinculos"
            className="flex h-full min-h-[7.5rem] flex-col rounded-2xl border border-white/80 bg-card p-4 shadow-[var(--shadow-elevation-2)] ring-1 ring-white/70 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-border dark:ring-0"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <Link2 className="h-5 w-5" aria-hidden />
            </span>
            <span className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              Cuidado
            </span>
            <span className="mt-1 text-base font-semibold text-foreground">
              Vinculações
            </span>
            <span className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Profissionais com quem você pode compartilhar um relato, exame ou consulta.
            </span>
          </Link>
        </li>
        <li>
          <Link
            href="/mapa-saude/familia"
            className="flex h-full min-h-[7.5rem] flex-col rounded-2xl border border-white/80 bg-card p-4 shadow-[var(--shadow-elevation-2)] ring-1 ring-white/70 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-border dark:ring-0"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/12 text-primary">
              <Users className="h-5 w-5" aria-hidden />
            </span>
            <span className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              Família
            </span>
            <span className="mt-1 text-base font-semibold text-foreground">
              Cuidado compartilhado
            </span>
            <span className="mt-1 text-sm leading-relaxed text-muted-foreground">
              Convide pai, mãe ou avós para acompanhar o mesmo perfil com login próprio.
            </span>
          </Link>
        </li>
      </ul>
    </div>
  );
}
