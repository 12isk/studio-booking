// Opening hours: one window a day for the whole studio, in minutes from local midnight. An end at or before
// the start is on the next day, so 20:00–02:00 is 1200–1560 and 00:00–00:00 is open all day.

export type HoursRow = { weekday: number; start_minute: number; end_minute: number };
export type HoursDay = { weekday: number; open: boolean; start: string; end: string };
export const DEFAULT_OPEN = { start: "10:00", end: "22:00" };
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];
const DAY = 1440;

const minutesOf = (hm: unknown): number | null => {
  const m = typeof hm === "string" ? /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hm) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const clock = (minute: number) => `${String(Math.floor((minute % DAY) / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
export const endsNextDay = (start: string, end: string): boolean => end !== "00:00" && end <= start;

export function hoursFromForm(form: FormData): { ok: true; rows: HoursRow[] } | { ok: false; error: "empty" | "invalid" } {
  const rows: HoursRow[] = [];
  for (const weekday of WEEKDAYS) {
    if (!form.get(`open-${weekday}`)) continue;
    const start = minutesOf(form.get(`start-${weekday}`)), end = minutesOf(form.get(`end-${weekday}`));
    if (start === null || end === null) return { ok: false, error: "invalid" };
    rows.push({ weekday, start_minute: start, end_minute: end <= start ? end + DAY : end });
  }
  return rows.length ? { ok: true, rows } : { ok: false, error: "empty" };
}

/** What the form shows. `lossy`: a saved day doesn't fit in one window, so saving would change it. */
export function hoursToForm(rows: HoursRow[]): { days: HoursDay[]; lossy: boolean } {
  let lossy = false;
  const days = WEEKDAYS.map((weekday) => {
    const saved = rows.filter((r) => r.weekday === weekday).sort((a, b) => a.start_minute - b.start_minute);
    if (!saved.length) return { weekday, open: rows.length === 0, ...DEFAULT_OPEN };
    if (saved.length > 1 || saved[0].end_minute - saved[0].start_minute > DAY) lossy = true;
    return { weekday, open: true, start: clock(saved[0].start_minute), end: clock(saved[0].end_minute) };
  });
  return { days, lossy };
}
