import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SCHEDULE_TIMEZONE,
  essaWeekdayOccurrence,
  nextCalendarWeekRange,
  normalizePtExpression,
  resolveAppointmentWindow,
} from "./schedule-temporal-parse";
import { DateTime } from "luxon";

const REF = DateTime.fromObject(
  { year: 2026, month: 4, day: 29, hour: 12, minute: 0 },
  { zone: DEFAULT_SCHEDULE_TIMEZONE }
).toJSDate();

test("normalizePtExpression remove acentos", () => {
  assert.equal(normalizePtExpression("  Amanhã  "), "amanha");
  assert.equal(normalizePtExpression("Próxima segunda-feira"), "proxima segunda feira");
});

test("amanhã = 30 abril 2026 (civil SP)", () => {
  const r = resolveAppointmentWindow("amanhã", REF, DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const s = DateTime.fromJSDate(r.startUtc, { zone: "utc" }).setZone(DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(s.toISODate(), "2026-04-30");
});

test("semana que vem: 4–10 maio 2026 (seg–dom)", () => {
  const r = resolveAppointmentWindow("semana que vem", REF, DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const s = DateTime.fromJSDate(r.startUtc, { zone: "utc" }).setZone(DEFAULT_SCHEDULE_TIMEZONE);
  const e = DateTime.fromJSDate(r.endUtc, { zone: "utc" }).setZone(DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(s.weekday, 1);
  assert.equal(s.toISODate(), "2026-05-04");
  assert.equal(e.weekday, 7);
  assert.equal(e.toISODate(), "2026-05-10");
});

test("próxima segunda após quarta 29/04 = 4 maio", () => {
  const r = resolveAppointmentWindow("próxima segunda", REF, DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const s = DateTime.fromJSDate(r.startUtc, { zone: "utc" }).setZone(DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(s.toISODate(), "2026-05-04");
});

test("próxima quinta quando hoje é quinta = +7 dias", () => {
  const thu = DateTime.fromObject(
    { year: 2026, month: 5, day: 7, hour: 10, minute: 0 },
    { zone: DEFAULT_SCHEDULE_TIMEZONE }
  ).toJSDate();
  const r = resolveAppointmentWindow("próxima quinta", thu, DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const s = DateTime.fromJSDate(r.startUtc, { zone: "utc" }).setZone(DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(s.toISODate(), "2026-05-14");
});

test("quinta dia 30 de abril 2026", () => {
  const r = resolveAppointmentWindow(
    "quinta dia 30 de abril",
    REF,
    DEFAULT_SCHEDULE_TIMEZONE
  );
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const s = DateTime.fromJSDate(r.startUtc, { zone: "utc" }).setZone(DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(s.toISODate(), "2026-04-30");
});

test("quinta dia 29 de abril 2026 é ambíguo (29 é quarta)", () => {
  const r = resolveAppointmentWindow(
    "quinta dia 29 de abril",
    REF,
    DEFAULT_SCHEDULE_TIMEZONE
  );
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.code, "AMBIGUOUS");
});

test("30 de abril sem weekday — ano corrente se ainda futuro", () => {
  const r = resolveAppointmentWindow("30 de abril", REF, DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const s = DateTime.fromJSDate(r.startUtc, { zone: "utc" }).setZone(DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(s.toISODate(), "2026-04-30");
});

test("nextCalendarWeekRange: domingo civil = segunda + 6 dias", () => {
  const nowLux = DateTime.fromJSDate(REF, { zone: DEFAULT_SCHEDULE_TIMEZONE });
  const { start, end } = nextCalendarWeekRange(nowLux);
  const endStart = end.setZone(DEFAULT_SCHEDULE_TIMEZONE).startOf("day");
  assert.equal(endStart.diff(start, "days").days, 6);
});

test("essa terça com hoje domingo → terça iminente (26/05/2026)", () => {
  const sun = DateTime.fromObject(
    { year: 2026, month: 5, day: 24, hour: 10, minute: 0 },
    { zone: DEFAULT_SCHEDULE_TIMEZONE },
  ).toJSDate();
  const r = resolveAppointmentWindow("essa terça", sun, DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const s = DateTime.fromJSDate(r.startUtc, { zone: "utc" }).setZone(DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(s.toISODate(), "2026-05-26");
  assert.equal(s.weekday, 2);
});

test("essa quinta com hoje domingo → quinta iminente", () => {
  const sun = DateTime.fromObject(
    { year: 2026, month: 5, day: 24, hour: 10, minute: 0 },
    { zone: DEFAULT_SCHEDULE_TIMEZONE },
  ).toJSDate();
  const r = resolveAppointmentWindow("essa quinta", sun, DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const s = DateTime.fromJSDate(r.startUtc, { zone: "utc" }).setZone(DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(s.toISODate(), "2026-05-28");
});

test("essa terça quando hoje é terça → hoje", () => {
  const tue = DateTime.fromObject(
    { year: 2026, month: 5, day: 26, hour: 9, minute: 0 },
    { zone: DEFAULT_SCHEDULE_TIMEZONE },
  ).toJSDate();
  const r = resolveAppointmentWindow("essa terça", tue, DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const s = DateTime.fromJSDate(r.startUtc, { zone: "utc" }).setZone(DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(s.toISODate(), "2026-05-26");
});

test("26/05 resolve para 26 de maio", () => {
  const sun = DateTime.fromObject(
    { year: 2026, month: 5, day: 24, hour: 10, minute: 0 },
    { zone: DEFAULT_SCHEDULE_TIMEZONE },
  ).toJSDate();
  const r = resolveAppointmentWindow("26/05", sun, DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  const s = DateTime.fromJSDate(r.startUtc, { zone: "utc" }).setZone(DEFAULT_SCHEDULE_TIMEZONE);
  assert.equal(s.toISODate(), "2026-05-26");
});

test("essaWeekdayOccurrence domingo→terça = +2 dias", () => {
  const sun = DateTime.fromObject(
    { year: 2026, month: 5, day: 24 },
    { zone: DEFAULT_SCHEDULE_TIMEZONE },
  );
  const tue = essaWeekdayOccurrence(sun, 2);
  assert.equal(tue.toISODate(), "2026-05-26");
});
