import { formatMoney, type Currency } from "@/lib/money";
import type { Dictionary } from "@/lib/i18n/fr";
import type { PublicOffering } from "@/lib/catalog";

export const hhmm = (minuteOfDay: number) => {
  const m = ((minuteOfDay % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export const durationLabel = (minutes: number, t: Dictionary["booking"]) =>
  minutes % 60 === 0 ? `${minutes / 60} ${t.hoursUnit}` : `${Math.floor(minutes / 60)} ${t.hoursUnit} ${String(minutes % 60).padStart(2, "0")}`;

export function offeringPrice(o: PublicOffering, currency: Currency, locale: "fr" | "en", t: Dictionary["booking"]) {
  const price = formatMoney(o.priceMinor, currency, locale);
  return o.kind === "hourly" ? `${price} ${t.perHour}` : `${price} · ${durationLabel(o.durationMinutes ?? 0, t)}`;
}

/** Local wall-clock time of an instant in the studio's time zone, "19:00". */
export function clock(instant: Date, timeZone: string) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(instant);
}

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
