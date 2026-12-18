import { z } from "zod";
import { localToUtc } from "@/lib/time";
import { addDays } from "@/lib/format";
import type { AddonPrice, OfferingPrice, PriceLine } from "@/lib/pricing";

const hm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const minutesOf = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));

/** Local date + "HH:MM" start/end in the studio's zone -> UTC range. An end at or before the start runs past midnight. */
export function localSpan(date: string, start: string, end: string, timeZone: string): { start: Date; end: Date } | null {
  const r = localSpanChecked(date, start, end, timeZone);
  return "error" in r ? null : r;
}

export type SpanError = "sameTime" | "dstGap";
export function localSpanChecked(date: string, start: string, end: string, timeZone: string): { start: Date; end: Date } | { error: SpanError } {
  const s = minutesOf(start);
  let e = minutesOf(end);
  if (e === s) return { error: "sameTime" };
  if (e < s) e += 1440;
  const a = localToUtc(date, s, timeZone), b = localToUtc(date, e, timeZone);
  if (!a || !b) return { error: "dstGap" };
  return { start: a, end: b };
}

/** Staff booking: a service, a UTC span the page already checked (slot or custom time), extras, the client.
 *  `price` empty = the service's computed price; a number = staff override, in major units. */
export const ManualBooking = z.object({
  roomId: z.uuid(), offeringId: z.uuid(),
  start: z.iso.datetime({ offset: true }), end: z.iso.datetime({ offset: true }),
  addonIds: z.array(z.uuid()).max(20).default([]),
  name: z.string().trim().min(2).max(80), phone: z.string().trim().min(6).max(24),
  email: z.union([z.string().trim().pipe(z.email().max(120)), z.literal("")]).default(""),
  status: z.enum(["confirmed", "pending_approval"]),
  price: z.union([z.literal(""), z.coerce.number().nonnegative().max(100_000_000)]).default(""),
  note: z.string().trim().max(500).optional(),
}).refine((b) => {
  const ms = Date.parse(b.end) - Date.parse(b.start);
  return ms > 0 && ms <= 24 * 3_600_000;
}, { path: ["end"] });

/** Price of a staff booking. Hourly services and per-hour extras bill the real minutes;
 *  block and service prices stay flat even when staff pick a custom length. No deposit minimum: nothing is charged online. */
export function manualPrice(offering: OfferingPrice, addons: AddonPrice[], minutes: number): { lines: PriceLine[]; totalMinor: number } {
  const per = (hourly: number) => Math.round((hourly * minutes) / 60);
  const lines: PriceLine[] = [
    { label: offering.name, amountMinor: offering.kind === "hourly" ? per(offering.priceMinor) : offering.priceMinor, kind: "offering" },
    ...addons.map((a) => ({ label: a.name, amountMinor: a.perHour ? per(a.priceMinor) : a.priceMinor, kind: "addon" as const })),
  ];
  return { lines, totalMinor: lines.reduce((s, l) => s + l.amountMinor, 0) };
}

/** The day chips of the staff picker: today and the next n-1 local dates. */
export const staffDays = (today: string, n: number) => Array.from({ length: n }, (_, i) => addDays(today, i));

export const BlockInput = z.object({
  roomId: z.union([z.uuid(), z.literal("")]), date: z.iso.date(), start: hm, end: hm,
  reason: z.string().trim().max(120).optional(),
});
