"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "next-themes";
import {
  createViewDay,
  createViewWeek,
  type CalendarEventExternal,
} from "@schedule-x/calendar";
import { createEventsServicePlugin } from "@schedule-x/events-service";
import { ScheduleXCalendar, useNextCalendarApp } from "@schedule-x/react";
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
  to: "até",
};

function createPortugueseViews() {
  const week = createViewWeek();
  week.label = "Semana";
  const day = createViewDay();
  day.label = "Dia";
  return [week, day] as const;
}

/** Altura da grade semanal: preenche a viewport sem scroll excessivo no desktop. */
function computeWeekGridHeight(): number {
  if (typeof window === "undefined") return 760;
  const available = window.innerHeight - 180;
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
  const [gridHeight, setGridHeight] = useState(760);
  const eventsService = useMemo(() => createEventsServicePlugin(), []);
  const onSlotClickRef = useRef(onSlotClick);
  const onEventClickRef = useRef(onEventClick);
  const onRangeUpdateRef = useRef(onRangeUpdate);

  useEffect(() => {
    onSlotClickRef.current = onSlotClick;
    onEventClickRef.current = onEventClick;
    onRangeUpdateRef.current = onRangeUpdate;
  }, [onSlotClick, onEventClick, onRangeUpdate]);

  useEffect(() => {
    function updateGridHeight() {
      setGridHeight(computeWeekGridHeight());
    }
    updateGridHeight();
    window.addEventListener("resize", updateGridHeight);
    return () => window.removeEventListener("resize", updateGridHeight);
  }, []);

  const calendarViews = useMemo(() => createPortugueseViews(), []);

  const calendar = useNextCalendarApp(
    {
      locale: "pt-BR",
      firstDayOfWeek: 1,
      timezone: timeZone,
      defaultView: "week",
      views: [...calendarViews],
      dayBoundaries: { start: "07:00", end: "21:00" },
      weekOptions: { gridStep: 30, gridHeight },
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
    [eventsService, gridHeight],
  );

  useEffect(() => {
    if (!eventsService) return;
    const events: CalendarEventExternal[] = appointments.map((a) =>
      appointmentToCalendarEvent(a, timeZone),
    );
    eventsService.set(events);
  }, [appointments, eventsService, timeZone]);

  useEffect(() => {
    if (!calendar) return;
    calendar.setTheme(resolvedTheme === "dark" ? "dark" : "light");
  }, [calendar, resolvedTheme]);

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
