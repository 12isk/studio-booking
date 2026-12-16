import { generateSlots, type Busy, type OpeningWindow, type Slot } from "@/lib/slots";
import { localToUtc, parseRange } from "@/lib/time";
import type { PublicOffering } from "@/lib/catalog";

export type StudioRules = {
  timezone: string;
  slot_step_minutes: number;
  lead_time_minutes: number;
  horizon_days: number;
  buffer_minutes: number;
};

/** Session length in real minutes: fixed for block/service, chosen by the guest for hourly. */
export function sessionMinutes(offering: Pick<PublicOffering, "kind" | "durationMinutes" | "minMinutes" | "maxMinutes">, requested?: number): number | null {
  if (offering.kind !== "hourly") return offering.durationMinutes;
  const m = requested ?? offering.minMinutes ?? 60;
  if (!Number.isInteger(m) || m <= 0 || m % 30 !== 0) return null;
  if (offering.minMinutes && m < offering.minMinutes) return null;
  if (offering.maxMinutes && m > offering.maxMinutes) return null;
  return m;
}

/** Hourly durations offered in the picker, every 30 minutes between min and max (capped at 12 h). */
export function durationChoices(offering: Pick<PublicOffering, "kind" | "durationMinutes" | "minMinutes" | "maxMinutes">): number[] {
  if (offering.kind !== "hourly") return offering.durationMinutes ? [offering.durationMinutes] : [];
  const min = offering.minMinutes ?? 60;
  const max = Math.min(offering.maxMinutes ?? 720, 720);
  const out: number[] = [];
  for (let m = min; m <= max; m += min >= 120 ? 60 : 30) out.push(m);
  return out;
}

/** The UTC window to ask busy_ranges for: the local day plus a day after (sessions can run past midnight). */
export function dayWindow(date: string, timeZone: string): { from: Date; to: Date } {
  const from = localToUtc(date, 0, timeZone) ?? localToUtc(date, 60, timeZone)!;
  const to = localToUtc(date, 2 * 1440, timeZone) ?? new Date(from.getTime() + 2 * 86_400_000);
  return { from, to };
}

export function busyFromRpc(rows: { room_id: string; busy: string }[], roomId: string): Busy[] {
  return rows.filter((r) => r.room_id === roomId).map((r) => parseRange(r.busy));
}

export function slotsFor(args: {
  date: string; roomId: string; minutes: number; rules: StudioRules; hours: OpeningWindow[]; busy: Busy[]; now: Date;
}): Slot[] {
  return generateSlots({
    date: args.date, timeZone: args.rules.timezone, roomId: args.roomId, hours: args.hours, busy: args.busy,
    durationMinutes: args.minutes, stepMinutes: args.rules.slot_step_minutes, bufferMinutes: args.rules.buffer_minutes,
    leadTimeMinutes: args.rules.lead_time_minutes, horizonDays: args.rules.horizon_days, now: args.now,
  });
}
