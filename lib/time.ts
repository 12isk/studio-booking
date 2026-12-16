import { TZDate } from "@date-fns/tz";

// All storage is UTC. These helpers convert a studio's local wall clock to UTC instants and back.

/** "YYYY-MM-DD" + minutes since local midnight (may exceed 1440 for past-midnight hours) -> UTC Date.
 *  Returns null when that wall-clock time does not exist (spring-forward gap).
 *  For the repeated hour in autumn, the later (standard-time) instant is used. */
export function localToUtc(date: string, minuteOfDay: number, timeZone: string): Date | null {
  const [y, m, d] = date.split("-").map(Number);
  const dayOffset = Math.floor(minuteOfDay / 1440);
  const minutes = minuteOfDay - dayOffset * 1440;
  const h = Math.floor(minutes / 60);
  const min = minutes % 60;
  const t = new TZDate(y, m - 1, d + dayOffset, h, min, timeZone);
  if (t.getHours() !== h || t.getMinutes() !== min) return null; // nonexistent local time
  return new Date(t.getTime());
}

/** ISO weekday (1 = Monday ... 7 = Sunday) of a local calendar date. */
export function isoWeekday(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

/** Local calendar date ("YYYY-MM-DD") of an instant in a time zone. */
export function localDateOf(instant: Date, timeZone: string): string {
  const t = new TZDate(instant.getTime(), timeZone);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
}

/** Real elapsed minutes between two instants (what a session is billed on). */
export function elapsedMinutes(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / 60000);
}

export function formatInStudioTz(instant: Date, timeZone: string, locale: "fr" | "en" = "fr"): string {
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    timeZone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(instant);
}

/** Postgres tstzrange literal, half-open. */
export function toRange(start: Date, end: Date): string {
  return `[${start.toISOString()},${end.toISOString()})`;
}

/** Parse a Postgres tstzrange text like ["2027-01-10 10:00:00+00","2027-01-10 12:00:00+00"). */
export function parseRange(range: string): { start: Date; end: Date } {
  const m = /^[[(]"?([^",]+)"?,"?([^")]+)"?[\])]$/.exec(range.trim());
  if (!m) throw new Error(`Bad range ${range}`);
  const iso = (s: string) => new Date(s.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00"));
  return { start: iso(m[1]), end: iso(m[2]) };
}

/** Wall-clock minutes of an instant counted from local midnight of `date` (e.g. 25:30 = 01:30 the next day).
 *  Unlike elapsed time, this matches rulers and opening hours on DST days. */
export function wallMinutes(date: string, instant: Date, timeZone: string): number {
  const t = new TZDate(instant.getTime(), timeZone);
  const [y, m, d] = date.split("-").map(Number);
  const dayDiff = Math.round((Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) - Date.UTC(y, m - 1, d)) / 86_400_000);
  return dayDiff * 1440 + t.getHours() * 60 + t.getMinutes();
}
