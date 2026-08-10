"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import {
  createCalendar,
  createViewDay,
  createViewWeek,
  type CalendarApp,
  type CalendarEventExternal,
} from "@schedule-x/calendar";
import { createEventsServicePlugin } from "@schedule-x/events-service";
import "temporal-polyfill/global";
import "@schedule-x/theme-default/dist/index.css";
import "@/styles/agenda-schedule-x.css";
import { AgendaCalendarErrorBoundary } from "@/components/dashboard/agenda/AgendaCalendarErrorBoundary";
import { AgendaTimeGridEvent } from "@/components/dashboard/agenda/AgendaTimeGridEvent";
import { StableScheduleXCalendar } from "@/components/dashboard/agenda/StableScheduleXCalendar";
import { appointmentToCalendarEvent } from "@/lib/agenda/schedule-x-mappers";
import type {
  AgendaCalendarAppointment,
  ScheduleXDateRange,
} from "@/lib/agenda/schedule-x-mappers";
import { logger } from "@/lib/logger";

const PT_BR_CALENDAR: Record<string, string> = {
  Today: "Hoje",
  Week: "Semana",
  Day: "Dia",
  Month: "Mês",
  View: "Visualização",
  Date: "Data",
  "Select View": "Escolher visualização",
  "Next period": "Próximo",
  "Previous period": "Anterior",
  "No events": "Sem marcações",
  to: "até",
};

/**
 * Obrigatório: referência estável de módulo.
 * Nunca passar `customComponents={{ timeGridEvent: ... }}` inline — o
 * Schedule-X faz destroy+render e pode crashar a página.
 * @see StableScheduleXCalendar
 */
const SCHEDULE_X_CUSTOM_COMPONENTS = {
  timeGridEvent: AgendaTimeGridEvent,
};

/**
 * Semana (grade) + Dia. A grade Semana do Schedule-X vem com
 * hasSmallScreenCompat=false e some no mobile — forçamos true para o seletor
 * mostrar Semana também em telas estreitas.
 */
function createPortugueseViews() {
  const week = createViewWeek();
  week.label = "Semana";
  week.hasSmallScreenCompat = true;
  const day = createViewDay();
  day.label = "Dia";
  return [week, day] as const;
}

/** Altura da grade: um pouco menor no mobile para caber no viewport. */
function computeWeekGridHeight(): number {
  if (typeof window === "undefined") return 760;
  const isNarrow = window.innerWidth < 700;
  const chrome = isNarrow ? 220 : 180;
  const available = window.innerHeight - chrome;
  if (isNarrow) return Math.min(Math.max(available, 480), 720);
  return Math.min(Math.max(available, 600), 900);
}

function temporalAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof Temporal !== "undefined" &&
    typeof Temporal.Now?.zonedDateTimeISO === "function" &&
    typeof Temporal.ZonedDateTime?.from === "function"
  );
}

export type AgendaSlotSelection = {
  dateValue: string;
  timeValue: string;
};

type Props = {
  appointments: AgendaCalendarAppointment[];
  timeZone: string;
  onSlotClick: (slot: AgendaSlotSelection) => void;
  onEventClick: (appointmentId: string) => void;
  onRangeUpdate: (range: ScheduleXDateRange) => void;
};

/**
 * Grade Schedule-X da agenda.
 *
 * Ciclo de vida (Fase B):
 * - createCalendar só quando themeReady + timeZone + remountKey mudam
 * - appointments / loading / plano NÃO recriam o calendário (só eventsService.set)
 * - destroy fica a cargo exclusivo do ScheduleXCalendar (effect cleanup)
 * - tema dark/light via setTheme, sem remount
 */
export function AgendaScheduleXView({
  appointments,
  timeZone,
  onSlotClick,
  onEventClick,
  onRangeUpdate,
}: Props) {
  const { resolvedTheme } = useTheme();
  const [calendar, setCalendar] = useState<CalendarApp | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [remountKey, setRemountKey] = useState(0);
  const eventsService = useMemo(() => createEventsServicePlugin(), []);
  const onSlotClickRef = useRef(onSlotClick);
  const onEventClickRef = useRef(onEventClick);
  const onRangeUpdateRef = useRef(onRangeUpdate);
  const timeZoneRef = useRef(timeZone);
  // next-themes começa com undefined no SSR/primeiro paint — só montamos o
  // calendário quando light|dark estiver resolvido, para isDark nascer certo.
  const themeReady = resolvedTheme === "light" || resolvedTheme === "dark";

  useEffect(() => {
    onSlotClickRef.current = onSlotClick;
    onEventClickRef.current = onEventClick;
    onRangeUpdateRef.current = onRangeUpdate;
  }, [onSlotClick, onEventClick, onRangeUpdate]);

  useEffect(() => {
    timeZoneRef.current = timeZone;
  }, [timeZone]);

  // createCalendar próprio: useNextCalendarApp só monta 1× e engolia novas views.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!themeReady) return;

    if (!temporalAvailable()) {
      setInitError("O calendário precisa do suporte Temporal neste navegador.");
      setCalendar(null);
      return;
    }

    let app: CalendarApp | null = null;
    const initialIsDark = resolvedTheme === "dark";

    try {
      const views = createPortugueseViews();
      app = createCalendar(
        {
          locale: "pt-BR",
          firstDayOfWeek: 1,
          timezone: timeZone,
          defaultView: "week",
          views: [...views],
          dayBoundaries: { start: "07:00", end: "21:00" },
          weekOptions: {
            gridStep: 30,
            gridHeight: computeWeekGridHeight(),
            eventWidth: 95,
            eventOverlap: false,
          },
          isDark: initialIsDark,
          translations: { "pt-BR": PT_BR_CALENDAR },
          calendars: {
            appointment: {
              colorName: "appointment",
              lightColors: {
                main: "#1d6fb8",
                container: "#e8f1fa",
                onContainer: "#0f2744",
              },
              darkColors: {
                main: "#5ba3e8",
                container: "#1a3050",
                onContainer: "#e8f1fa",
              },
            },
          },
          callbacks: {
            onClickDateTime(dateTime) {
              const tz = timeZoneRef.current;
              const dt = dateTime.withTimeZone(tz);
              onSlotClickRef.current({
                dateValue: `${String(dt.year).padStart(4, "0")}-${String(dt.month).padStart(2, "0")}-${String(dt.day).padStart(2, "0")}`,
                timeValue: `${String(dt.hour).padStart(2, "0")}:${String(dt.minute).padStart(2, "0")}`,
              });
            },
            onEventClick(event) {
              onEventClickRef.current(String(event.id));
            },
            onRangeUpdate(range) {
              onRangeUpdateRef.current(range);
            },
          },
        },
        [eventsService],
      );
    } catch (e) {
      logger.error("createCalendar failed", {
        feature: "agenda-calendar",
        error: e instanceof Error ? e.message : String(e),
      });
      setInitError(e instanceof Error ? e.message : "Falha ao iniciar o calendário.");
      setCalendar(null);
      return;
    }

    setInitError(null);
    setCalendar(app);

    // destroy: exclusivo do StableScheduleXCalendar → ScheduleXCalendar cleanup.
    // Não chamar app.destroy() aqui (destroy duplo também crasha).
    return () => {
      setCalendar(null);
    };
    // appointments / loading / plano propositalmente fora das deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isDark inicial; toggles usam setTheme
  }, [eventsService, timeZone, themeReady, remountKey]);

  useEffect(() => {
    if (!eventsService) return;
    const events: CalendarEventExternal[] = [];
    for (const a of appointments) {
      try {
        events.push(appointmentToCalendarEvent(a, timeZone));
      } catch (e) {
        logger.warn("evento ignorado (datas inválidas)", {
          feature: "agenda-calendar",
          appointmentId: a.id,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }
    try {
      eventsService.set(events);
    } catch (e) {
      logger.error("eventsService.set failed", {
        feature: "agenda-calendar",
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }, [appointments, eventsService, timeZone]);

  useEffect(() => {
    if (!calendar || !themeReady) return;
    try {
      calendar.setTheme(resolvedTheme === "dark" ? "dark" : "light");
    } catch (e) {
      logger.warn("setTheme failed", {
        feature: "agenda-calendar",
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }, [calendar, resolvedTheme, themeReady]);

  const retry = () => {
    setInitError(null);
    setCalendar(null);
    setRemountKey((k) => k + 1);
  };

  if (initError) {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card px-4 text-center">
        <p className="text-sm font-medium text-foreground">Não foi possível iniciar a agenda.</p>
        <p className="max-w-sm text-xs text-muted-foreground">{initError}</p>
        <button
          type="button"
          className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground"
          onClick={retry}
        >
          Tentar de novo
        </button>
      </div>
    );
  }

  if (!calendar) {
    return (
      <div className="flex h-full min-h-[240px] items-center justify-center text-sm text-muted-foreground">
        Preparando calendário…
      </div>
    );
  }

  return (
    <AgendaCalendarErrorBoundary onRetry={retry}>
      <div className="agenda-schedule-x-root flex h-full min-h-0 w-full flex-col">
        <StableScheduleXCalendar
          calendarApp={calendar}
          customComponents={SCHEDULE_X_CUSTOM_COMPONENTS}
        />
      </div>
    </AgendaCalendarErrorBoundary>
  );
}
