import { DateTime } from "luxon";

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function validDate(date: string): void {
  if (!DATE_ONLY.test(date) || !DateTime.fromFormat(date, "yyyy-MM-dd", { zone: "UTC" }).isValid) {
    throw new Error(`Invalid date: ${date}`);
  }
}

/** Return the local calendar date (YYYY-MM-DD) of an ISO instant in the given time zone. */
export function localDateOf(iso: string, timeZone: string): string {
  const dt = DateTime.fromISO(iso, { setZone: true }).setZone(timeZone);
  if (!dt.isValid) throw new Error(`Invalid ISO instant: ${iso}`);
  return dt.toFormat("yyyy-MM-dd");
}

/** Start of the local day and start of the next day (exclusive), both as ISO UTC strings. */
export function dayBounds(date: string, timeZone: string): { start: string; endExclusive: string } {
  validDate(date);
  const start = DateTime.fromISO(date, { zone: timeZone }).startOf("day");
  if (!start.isValid) throw new Error(`Invalid date for time zone: ${date}`);
  const end = start.plus({ days: 1 });
  return {
    start: start.toUTC().toISO({ suppressMilliseconds: false }) as string,
    endExclusive: end.toUTC().toISO({ suppressMilliseconds: false }) as string,
  };
}

/** Monday of the week containing a plain YYYY-MM-DD date. Pure UTC date math, no host time zone. */
export function weekStartOf(date: string): string {
  validDate(date);
  const dt = DateTime.fromISO(date, { zone: "UTC" });
  return dt.minus({ days: dt.weekday - 1 }).toFormat("yyyy-MM-dd");
}

export function addDays(date: string, days: number): string {
  validDate(date);
  return DateTime.fromISO(date, { zone: "UTC" }).plus({ days }).toFormat("yyyy-MM-dd");
}

/** Seven plain dates from Monday through Sunday. */
export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

/** dida CLI accepts a timestamp with a +0000 offset, e.g. 2026-12-19T16:00:00+0000. */
export function toDidaTime(iso: string): string {
  const dt = DateTime.fromISO(iso, { setZone: true }).toUTC();
  if (!dt.isValid) throw new Error(`Invalid ISO instant: ${iso}`);
  return dt.toFormat("yyyy-MM-dd'T'HH:mm:ss'+0000'");
}

export function isDateOnly(value: string): boolean {
  return DATE_ONLY.test(value) && DateTime.fromFormat(value, "yyyy-MM-dd", { zone: "UTC" }).isValid;
}
