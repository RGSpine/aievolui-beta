"use client";

import { Suspense, useState, useTransition, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import {
  Activity,
  CalendarClock,
  CalendarPlus,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Circle,
  ClipboardList,
  GitBranch,
  History,
  MessageCircle,
  Mic,
  NotebookPen,
  Pencil,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import type {
  HealthMapAppointmentView,
  HealthMapConsultationView,
  HealthMapSnapshot,
} from "@/app/actions/b2c-health";
import { toggleHealthTask } from "@/app/actions/b2c-health";
import { HealthIntakePanel } from "@/components/b2c/HealthIntakePanel";
import { HealthChatPanel } from "@/components/b2c/HealthChatPanel";
import { DailyHealthCheckPanel } from "@/components/b2c/DailyHealthCheckPanel";
import { HealthJournalPanel } from "@/components/b2c/HealthJournalPanel";
import { ShareHealthUpdateButton } from "@/components/b2c/ShareHealthUpdateButton";
import { CareTimelinePanel } from "@/components/b2c/CareTimelinePanel";
import { CareSchedulePanel } from "@/components/b2c/CareSchedulePanel";
import {
  HealthConsultationEditor,
  HealthPanoramaEditor,
} from "@/components/b2c/HealthRecordEditors";
import { PatientGoogleCalendarCard } from "@/components/b2c/PatientGoogleCalendarCard";
import { relationshipLabel } from "@/lib/b2c/active-profile";
import type { PatientMapSectionSlug } from "@/lib/b2c/patient-map-sections";
import { cn } from "@/lib/utils";

type Props = {
  snapshot: HealthMapSnapshot;
  section: PatientMapSectionSlug;
  justBooked?: boolean;
  bookedSlotId?: string | null;
};

const TASK_TYPE_LABEL: Record<string, string> = {
  MEDICATION: "Medicação",
  EXAM: "Exame",
  RETURN_VISIT: "Retorno",
  WATER: "Hidratação",
  OTHER: "Outro",
};

function sourceLabel(sourceType: string | null): string {
  if (sourceType === "consultation_audio") return "Áudio";
  if (sourceType === "consultation_bundle") return "Áudio + anexos";
  if (sourceType === "exam_ocr") return "Exame / laudo";
  return "Registro";
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function SectionShell({
  id,
  step,
  title,
  subtitle,
  icon: Icon,
  children,
  className,
}: {
  id: string;
  step: string;
  title: string;
  subtitle: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={cn(
        "scroll-mt-28 clinical-grouped overflow-hidden rounded-2xl border border-white/80 bg-card shadow-[var(--shadow-elevation-2)] ring-1 ring-white/70",
        className,
      )}
    >
      <header className="border-b border-border/70 bg-gradient-to-r from-primary/[0.06] to-transparent px-4 py-4 sm:px-5">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              {step}
            </p>
            <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-foreground">
              {title}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {subtitle}
            </p>
          </div>
        </div>
      </header>
      <div className="px-4 py-4 sm:px-5 sm:py-5">{children}</div>
    </section>
  );
}

function BulletBlock({
  title,
  items,
}: {
  title: string;
  items: string[];
}) {
  if (items.length === 0) return null;
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <ul className="mt-1.5 space-y-1">
        {items.map((item) => (
          <li
            key={item}
            className="flex gap-2 text-sm leading-relaxed text-foreground"
          >
            <span className="text-primary" aria-hidden>
              •
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AppointmentRow({
  appt,
  tone = "upcoming",
}: {
  appt: HealthMapAppointmentView;
  tone?: "upcoming" | "past";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const linked = Boolean(appt.dualBookingId);
  const statusLabel =
    appt.linkStatus === "CONFIRMED"
      ? "Confirmada"
      : appt.linkStatus === "CANCELLED"
        ? "Desmarcada"
        : appt.linkStatus === "PENDING"
          ? "Aguardando confirmação"
          : tone === "upcoming"
            ? "Próxima"
            : "Feita";

  function updateLink(action: "confirm" | "cancel") {
    if (!appt.dualBookingId) return;
    startTransition(async () => {
      const { setDualBookingFromPatient } = await import("@/app/actions/showcase-dual-booking");
      const result = await setDualBookingFromPatient({
        bookingId: appt.dualBookingId!,
        action,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(
        action === "cancel"
          ? "Consulta desmarcada nas duas agendas."
          : "Consulta confirmada nas duas agendas.",
      );
      router.refresh();
    });
  }

  return (
    <li className="rounded-xl border border-border bg-background px-3 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            {appt.professionalName}
            {appt.specialty ? (
              <span className="font-normal text-muted-foreground">
                {" "}
                · {appt.specialty}
              </span>
            ) : null}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatDateTime(appt.datetime)}
            {appt.headline ? ` · ${appt.headline}` : ""}
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
            tone === "upcoming"
              ? "bg-primary/12 text-primary"
              : "bg-muted text-muted-foreground",
          )}
        >
          {statusLabel}
        </span>
      </div>
      {linked && tone === "upcoming" && appt.linkStatus !== "CANCELLED" ? (
        <div className="mt-2 flex gap-2">
          {appt.linkStatus === "PENDING" ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => updateLink("confirm")}
              className="inline-flex min-h-10 items-center rounded-md bg-success/15 px-3 text-sm font-medium text-success"
            >
              Confirmar
            </button>
          ) : null}
          <button
            type="button"
            disabled={pending}
            onClick={() => updateLink("cancel")}
            className="inline-flex min-h-10 items-center rounded-md border border-border px-3 text-sm font-medium text-foreground"
          >
            Desmarcar
          </button>
        </div>
      ) : null}
      {!linked && tone === "upcoming" ? (
        <Link
          href={`/reservar?slot=${encodeURIComponent(appt.id)}`}
          className="mt-2 inline-flex min-h-[2.5rem] items-center text-sm font-medium text-primary underline-offset-2 hover:underline"
        >
          Ver detalhes
        </Link>
      ) : null}
    </li>
  );
}

function ConsultationCard({
  consult,
  healthProfileId,
  onSaved,
  minorProfile = false,
}: {
  consult: HealthMapConsultationView;
  healthProfileId: string;
  onSaved: () => void;
  minorProfile?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const preview =
    consult.translatedExplanation.length > 140
      ? `${consult.translatedExplanation.slice(0, 140).trim()}…`
      : consult.translatedExplanation;

  return (
    <li className="overflow-hidden rounded-xl border border-border bg-background">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-[2.75rem] w-full items-start gap-3 px-3 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4"
        aria-expanded={open}
      >
        <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Stethoscope className="h-4 w-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted-foreground">
            {formatDateTime(consult.createdAt)} ·{" "}
            {sourceLabel(consult.sourceType)}
          </span>
          <span className="mt-0.5 block text-sm font-semibold text-foreground">
            {consult.professionalName || "Profissional não identificado"}
            {consult.specialty ? (
              <span className="font-normal text-muted-foreground">
                {" "}
                · {consult.specialty}
              </span>
            ) : null}
          </span>
          {!open ? (
            <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
              {preview || "Toque para ver o que foi dito."}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={cn(
            "mt-1 h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>
      {open && !editing ? (
        <div className="border-t border-border px-3 pb-4 pt-3 sm:px-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            O que foi dito
          </p>
          <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {consult.translatedExplanation || "Sem transcrição disponível."}
          </p>
          <BulletBlock title="Recomendações" items={consult.recommendations} />
          <BulletBlock
            title="Pontos de atenção"
            items={consult.attentionPoints}
          />
          <BulletBlock title="Orientações" items={consult.orientations} />
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-4 inline-flex min-h-[2.75rem] items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-primary hover:bg-primary/10"
          >
            <Pencil className="h-4 w-4" />
            Corrigir
          </button>
          <ShareHealthUpdateButton
            healthProfileId={healthProfileId}
            sourceId={consult.id}
            kind={consult.sourceType === "exam_ocr" ? "EXAM" : "CONSULTATION"}
            requiresGuardianConsent={minorProfile}
          />
        </div>
      ) : null}
      {editing ? (
        <HealthConsultationEditor
          healthProfileId={healthProfileId}
          consult={consult}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onSaved();
          }}
        />
      ) : null}
    </li>
  );
}

export function HealthMapClient({
  snapshot,
  section,
  justBooked = false,
  bookedSlotId = null,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editingPanorama, setEditingPanorama] = useState(false);

  function onToggle(taskId: string, isCompleted: boolean) {
    startTransition(async () => {
      const result = await toggleHealthTask({
        taskId,
        isCompleted,
        healthProfileId: snapshot.healthProfileId,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      router.refresh();
    });
  }

  const activeName =
    snapshot.activeProfile.name.split(" ")[0] ||
    snapshot.patient.name.split(" ")[0] ||
    "paciente";

  const openTasks = snapshot.tasks.filter((task) => !task.isCompleted);
  const recentTasks = snapshot.tasks.slice(0, 6);
  const pastAppointments = snapshot.pastAppointments ?? [];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 pb-8">
      <header className="relative overflow-hidden rounded-2xl border border-white/80 bg-card px-4 py-5 shadow-[var(--shadow-elevation-2)] ring-1 ring-white/70 sm:px-6 sm:py-6 dark:border-border dark:bg-card dark:ring-0">
        <div className="relative space-y-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
            Mapa de saúde
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[1.75rem]">
            Olá, {activeName}
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            Capte a consulta, veja o que foi dito, acompanhe seu estado e
            agenda, e tire dúvidas com o assistente — tudo em um só lugar.
          </p>
          <p className="text-xs text-muted-foreground">
            Perfil ativo: {snapshot.activeProfile.name} (
            {relationshipLabel(snapshot.activeProfile.relationship)})
          </p>
        </div>
      </header>

      {section === "agenda" && justBooked ? (
        <div
          role="status"
          className="rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-foreground"
        >
          Consulta reservada.
          {bookedSlotId ? (
            <>
              {" "}
              <Link
                href={`/reservar?slot=${encodeURIComponent(bookedSlotId)}`}
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                Abrir reserva
              </Link>
            </>
          ) : null}
        </div>
      ) : null}

      {!snapshot.profileComplete ? (
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Complete nome, telefone e nascimento em{" "}
          <Link href="/mapa-saude/perfil" className="font-medium text-primary">
            Meu perfil
          </Link>
          .
        </p>
      ) : null}

      {section === "captar" ? (
      <SectionShell
        id="zona-captar"
        step="1 · Captar"
        title="Registrar consulta"
        subtitle="Grave o áudio (até 6 min) e, se quiser, anexe até 3 laudos. A IA organiza tudo no seu mapa."
        icon={Mic}
      >
        <HealthIntakePanel
          key={`intake-${snapshot.healthProfileId}`}
          healthProfileId={snapshot.healthProfileId}
          profileName={snapshot.activeProfile.name}
          embedded
        />
      </SectionShell>
      ) : null}

      {section === "estado" ? (
      <SectionShell
        id="zona-estado"
        step="2 · Agora"
        title="Seu estado de saúde"
        subtitle="Resumo geral extraído pela IA a partir das consultas e exames que você enviou."
        icon={Sparkles}
      >
        {editingPanorama ? (
          <HealthPanoramaEditor
            healthProfileId={snapshot.healthProfileId}
            panorama={snapshot.healthPanorama ?? ""}
            onClose={() => setEditingPanorama(false)}
            onSaved={() => {
              setEditingPanorama(false);
              router.refresh();
            }}
          />
        ) : snapshot.healthPanorama?.trim() ? (
          <div className="space-y-3">
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
              {snapshot.healthPanorama}
            </p>
            <button
              type="button"
              onClick={() => setEditingPanorama(true)}
              className="inline-flex min-h-[2.75rem] items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-primary hover:bg-primary/10"
            >
              <Pencil className="h-4 w-4" />
              Corrigir panorama
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border bg-muted/30 px-4 py-5 text-sm text-muted-foreground">
            Ainda sem panorama.{" "}
            <Link href="/mapa-saude/captar" className="font-medium text-primary">
              Registre uma consulta
            </Link>{" "}
            para a IA montar uma visão clara do seu cuidado.
          </div>
        )}
        {openTasks.length > 0 ? (
          <p className="mt-4 text-xs text-muted-foreground">
            {openTasks.length} atividade
            {openTasks.length === 1 ? "" : "s"} em aberto na agenda abaixo.
          </p>
        ) : null}
      </SectionShell>
      ) : null}

      {section === "cronograma" ? (
      <SectionShell
        id="zona-cronograma"
        step="4 · Cronograma"
        title="Cronograma de cuidado"
        subtitle="Vacinas, marcos do desenvolvimento e consultas previstas por idade e fase de vida. Referência educativa — a caderneta prevalece."
        icon={CalendarDays}
      >
        <CareSchedulePanel
          key={`care-schedule-${snapshot.healthProfileId}`}
          healthProfileId={snapshot.healthProfileId}
          items={snapshot.careSchedule ?? []}
          enabled={snapshot.careScheduleEnabled}
          profileName={snapshot.activeProfile.name}
        />
      </SectionShell>
      ) : null}

      {section === "hoje" ? (
      <SectionShell
        id="zona-hoje"
        step="3 · Hoje"
        title="Como você está hoje"
        subtitle="Água, sono, urina, fezes e movimento. Opcional — complementa o panorama, não substitui uma consulta."
        icon={Activity}
      >
        <DailyHealthCheckPanel
          key={`daily-${snapshot.healthProfileId}`}
          healthProfileId={snapshot.healthProfileId}
          todayCheck={snapshot.todayCheck}
          recentDailyChecks={snapshot.recentDailyChecks}
          lifeStage={snapshot.careLifeStage ?? null}
        />
      </SectionShell>
      ) : null}

      {section === "relato" ? (
      <SectionShell
        id="zona-relato"
        step="4 · Relato"
        title="O que você sentiu"
        subtitle="Escreva ou grave um relato longo, separado da consulta. A IA cruza com o mapa e, se fizer sentido, indica um profissional."
        icon={NotebookPen}
      >
        <HealthJournalPanel
          key={`journal-${snapshot.healthProfileId}`}
          healthProfileId={snapshot.healthProfileId}
          entries={snapshot.journalEntries}
          minorProfile={snapshot.isMinorProfile}
        />
      </SectionShell>
      ) : null}

      {section === "agenda" ? (
      <SectionShell
        id="zona-agenda"
        step="5 · Agenda"
        title="Sua agenda de cuidado"
        subtitle="Próximas consultas, o que já foi feito e as últimas atividades geradas pela IA."
        icon={CalendarClock}
      >
        <div className="space-y-6">
          <Suspense fallback={null}>
            <PatientGoogleCalendarCard />
          </Suspense>
          <div>
            <div className="mb-3 flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" aria-hidden />
              <h3 className="text-sm font-semibold text-foreground">
                Próximas consultas
              </h3>
            </div>
            {snapshot.upcomingAppointments.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhuma consulta marcada. Encontre um profissional na vitrine.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {snapshot.upcomingAppointments.map((appt) => (
                  <AppointmentRow key={appt.id} appt={appt} tone="upcoming" />
                ))}
              </ul>
            )}
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Link
                href="/vitrine"
                className="inline-flex min-h-[2.75rem] flex-1 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CalendarPlus className="mr-2 h-4 w-4" aria-hidden />
                Abrir vitrine
              </Link>
              <Link
                href="/buscar"
                className="inline-flex min-h-[2.75rem] flex-1 items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Buscar perto de mim
              </Link>
            </div>
          </div>

          <div>
            <div className="mb-3 flex items-center gap-2">
              <History className="h-4 w-4 text-primary" aria-hidden />
              <h3 className="text-sm font-semibold text-foreground">
                Consultas já feitas
              </h3>
            </div>
            {pastAppointments.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Quando você concluir uma reserva, ela aparece aqui.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {pastAppointments.map((appt) => (
                  <AppointmentRow key={appt.id} appt={appt} tone="past" />
                ))}
              </ul>
            )}
          </div>

          <div>
            <div className="mb-3 flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-primary" aria-hidden />
              <h3 className="text-sm font-semibold text-foreground">
                Últimas atividades
              </h3>
            </div>
            {recentTasks.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Lembretes de medicação, exames e retornos surgem após captar
                uma consulta.
              </p>
            ) : (
              <ul className="space-y-2">
                {recentTasks.map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => onToggle(task.id, !task.isCompleted)}
                      className={cn(
                        "flex min-h-[2.75rem] w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        task.isCompleted
                          ? "border-border bg-muted/40 text-muted-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted/50",
                      )}
                    >
                      {task.isCompleted ? (
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
                      ) : (
                        <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            "block text-sm font-medium",
                            task.isCompleted && "line-through",
                          )}
                        >
                          {task.title}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {TASK_TYPE_LABEL[task.type] ?? task.type}
                          {task.scheduledTime
                            ? ` · ${formatDateTime(task.scheduledTime)}`
                            : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </SectionShell>
      ) : null}

      {section === "consultas" ? (
      <SectionShell
        id="zona-consultas"
        step="6 · Memória"
        title="O que foi dito nas consultas"
        subtitle="Toque em cada consulta para ler a explicação, recomendações e orientações."
        icon={Stethoscope}
      >
        {snapshot.consultations.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-muted/30 px-4 py-5 text-sm text-muted-foreground">
            Ainda não há consultas captadas.{" "}
            <Link href="/mapa-saude/captar" className="font-medium text-primary">
              Registre a primeira
            </Link>{" "}
            para ler aqui, em linguagem simples.
          </div>
        ) : (
          <ul className="space-y-3">
            {snapshot.consultations.map((consult) => (
              <ConsultationCard
                key={consult.id}
                consult={consult}
                healthProfileId={snapshot.healthProfileId}
                onSaved={() => router.refresh()}
                minorProfile={snapshot.isMinorProfile}
              />
            ))}
          </ul>
        )}
      </SectionShell>
      ) : null}

      {section === "linha" ? (
      <SectionShell
        id="zona-linha"
        step="7 · Linha"
        title="Linha do cuidado"
        subtitle="Relatos e consultas na ordem em que aconteceram. Você escolhe qual profissional vê esta linha. O assistente lê a mesma sequência."
        icon={GitBranch}
      >
        <CareTimelinePanel
          key={`timeline-${snapshot.healthProfileId}`}
          healthProfileId={snapshot.healthProfileId}
          events={snapshot.careTimeline}
          candidates={snapshot.shareCandidates}
        />
      </SectionShell>
      ) : null}

      {section === "perguntas" ? (
      <SectionShell
        id="zona-assistente"
        step="8 · Perguntas"
        title="Assistente clínico"
        subtitle="Pergunte sobre o que foi dito, o panorama ou o que fazer a seguir. Fontes científicas só se você pedir."
        icon={MessageCircle}
        className="shadow-[var(--shadow-elevation-2)]"
      >
        <HealthChatPanel
          key={`chat-${snapshot.healthProfileId}`}
          healthProfileId={snapshot.healthProfileId}
          profileName={snapshot.activeProfile.name}
          open
          embedded
        />
      </SectionShell>
      ) : null}
    </div>
  );
}
