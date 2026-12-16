import { z } from "zod";
import { localToUtc } from "@/lib/time";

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

export const ManualBooking = z.object({
  roomId: z.uuid(), date: z.iso.date(), start: hm, end: hm,
  name: z.string().trim().min(2).max(80), phone: z.string().trim().min(6).max(24),
  email: z.union([z.string().trim().pipe(z.email().max(120)), z.literal("")]).default(""),
  status: z.enum(["confirmed", "pending_approval"]),
  price: z.union([z.coerce.number().nonnegative().max(100_000_000), z.literal("")]).default(""),
  note: z.string().trim().max(500).optional(),
});

export const BlockInput = z.object({
  roomId: z.union([z.uuid(), z.literal("")]), date: z.iso.date(), start: hm, end: hm,
  reason: z.string().trim().max(120).optional(),
});
