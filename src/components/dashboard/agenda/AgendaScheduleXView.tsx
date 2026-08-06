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
import { ScheduleXCalendar } from "@schedule-x/react";
import "temporal-polyfill/global";
import "@schedule-x/theme-default/dist/index.css";
import "@/styles/agenda-schedule-x.css";
import { AgendaTimeGridEvent } from "@/components/dashboard/agenda/AgendaTimeGridEvent";
import { appointmentToCalendarEvent } from "@/lib/agenda/schedule-x-mappers";
import type {
  AgendaCalendarAppointment,
  ScheduleXDateRange,
} from "@/lib/agenda/schedule-x-mappers";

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

export function AgendaScheduleXView({
  appointments,
  timeZone,
  onSlotClick,
  onEventClick,
  onRangeUpdate,
}: Props) {
  const { resolvedTheme } = useTheme();
  const [calendar, setCalendar] = useState<CalendarApp | null>(null);
  const eventsService = useMemo(() => createEventsServicePlugin(), []);
  const onSlotClickRef = useRef(onSlotClick);
  const onEventClickRef = useRef(onEventClick);
  const onRangeUpdateRef = useRef(onRangeUpdate);
  // next-themes começa com undefined no SSR/primeiro paint — só montamos o
  // calendário quando light|dark estiver resolvido, para isDark nascer certo.
  const themeReady = resolvedTheme === "light" || resolvedTheme === "dark";

  useEffect(() => {
    onSlotClickRef.current = onSlotClick;
    onEventClickRef.current = onEventClick;
    onRangeUpdateRef.current = onRangeUpdate;
  }, [onSlotClick, onEventClick, onRangeUpdate]);

  // createCalendar próprio: useNextCalendarApp só monta 1× e engolia novas views.
  useEffect(() => {
    if (!themeReady) return;

    const views = createPortugueseViews();
    const app = createCalendar(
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
          // Deixa ~5% à direita para o clique no slot e evita card colado na borda.
          eventWidth: 95,
          // Lado a lado no mesmo horário (sem empilhar opacos um sobre o outro).
          eventOverlap: false,
        },
        isDark: resolvedTheme === "dark",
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
            const dt = dateTime.withTimeZone(timeZone);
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
    setCalendar(app);
    return () => {
      setCalendar(null);
    };
    // themeReady trava a criação até o tema existir; toggles posteriores usam setTheme.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resolvedTheme só para o isDark inicial
  }, [eventsService, timeZone, themeReady]);

  useEffect(() => {
    if (!eventsService) return;
    const events: CalendarEventExternal[] = appointments.map((a) =>
      appointmentToCalendarEvent(a, timeZone),
    );
    eventsService.set(events);
  }, [appointments, eventsService, timeZone]);

  useEffect(() => {
    if (!calendar || !themeReady) return;
    calendar.setTheme(resolvedTheme === "dark" ? "dark" : "light");
  }, [calendar, resolvedTheme, themeReady]);

  if (!calendar) return null;

  return (
    <div className="agenda-schedule-x-root flex h-full min-h-0 w-full flex-col">
      <ScheduleXCalendar
        calendarApp={calendar}
        customComponents={{
          timeGridEvent: AgendaTimeGridEvent,
        }}
      />
    </div>
  );
}
