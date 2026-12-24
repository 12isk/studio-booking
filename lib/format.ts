import { formatMoney, type Currency } from "@/lib/money";
import type { Dictionary } from "@/lib/i18n/fr";
import type { PublicOffering } from "@/lib/catalog";

export const hhmm = (minuteOfDay: number) => {
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export const durationLabel = (minutes: number, t: Dictionary["booking"]) =>
  minutes % 60 === 0 ? `${minutes / 60} ${t.hoursUnit}` : `${Math.floor(minutes / 60)} ${t.hoursUnit} ${String(minutes % 60).padStart(2, "0")}`;

/** How long a hold lasts, as the guest reads it: "10 min", "12 h", "1 h 30". */
export const holdLabel = (minutes: number, t: Dictionary["booking"]) =>
  minutes < 60 ? `${minutes} min` : durationLabel(minutes, t);

export function offeringPrice(o: PublicOffering, currency: Currency, locale: "fr" | "en", t: Dictionary["booking"]) {
  const price = formatMoney(o.priceMinor, currency, locale);
  return o.kind === "hourly" ? `${price} ${t.perHour}` : `${price} / ${durationLabel(o.durationMinutes ?? 0, t)}`;
}

/** Local wall-clock time of an instant in the studio's time zone, "19:00". */
export function clock(instant: Date, timeZone: string) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(instant);
}

/** A deadline as the guest reads it in the studio's time zone: "21:00" today, else "dim. 17 janv., 09:30". */
export function deadlineLabel(instant: Date, now: Date, timeZone: string, locale: "fr" | "en") {
  const localDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const day = localDay(instant);
  return day === localDay(now) ? clock(instant, timeZone) : `${dayLabel(day, locale)}, ${clock(instant, timeZone)}`;
}

/** The local day of an instant, "19 janvier 2027". */
export const dateLabel = (instant: Date, timeZone: string, locale: "fr" | "en" = "fr") =>
  new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", { timeZone, day: "numeric", month: "long", year: "numeric" }).format(instant);

export function dayLabel(date: string, locale: "fr" | "en", style: "short" | "long" = "short") {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    timeZone: "UTC", weekday: style, day: "numeric", month: style === "long" ? "long" : "short",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function addDays(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

type Window = { weekday: number; startMinute: number; endMinute: number };

const windowsText = (ws: Window[]) => ws.map((w) => `${hhmm(w.startMinute)}–${hhmm(w.endMinute)}`).join(", ");

/** Consecutive weekdays with the same opening windows, grouped: "Lundi – Samedi · 10:00–22:00". Closed days get text null. */
export function groupHours(windows: Window[], names: Record<number, string>) {
  const groups: { from: number; to: number; text: string | null }[] = [];
  for (let d = 1; d <= 7; d++) {
    const ws = windows.filter((w) => w.weekday === d);
    const text = ws.length ? windowsText(ws) : null;
    const last = groups[groups.length - 1];
    if (last && last.text === text) last.to = d;
    else groups.push({ from: d, to: d, text });
  }
  return groups.map((g) => ({ days: g.from === g.to ? names[g.from] : `${names[g.from]} – ${names[g.to]}`, text: g.text }));
}

/** Is the studio open at this wall-clock moment? Windows past midnight (end > 1440) count for the next day too. */
export function openState(windows: Window[], weekday: number, minute: number):
  { open: true; until: number } | { open: false; opensAt: number | null } {
  const prev = weekday === 1 ? 7 : weekday - 1;
  const late = windows.find((w) => w.weekday === prev && w.endMinute > 1440 && minute < w.endMinute - 1440);
  if (late) return { open: true, until: late.endMinute - 1440 };
  const today = windows.filter((w) => w.weekday === weekday);
  const now = today.find((w) => minute >= w.startMinute && minute < w.endMinute);
  if (now) return { open: true, until: now.endMinute };
  const next = today.find((w) => w.startMinute > minute);
  return { open: false, opensAt: next ? next.startMinute : null };
}
