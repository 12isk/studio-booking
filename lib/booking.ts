import { z } from "zod";
import type { Json } from "@/lib/database.types";
import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { quote, PricingError, type AddonPrice, type Quote } from "@/lib/pricing";
import { sessionMinutes, slotsFor, type StudioRules } from "@/lib/availability";
import { toRange } from "@/lib/time";
import type { Busy, OpeningWindow } from "@/lib/slots";
import type { PublicOffering } from "@/lib/catalog";
import type { Currency } from "@/lib/money";
import { holdExpiry } from "@/lib/payments";

export const HoldInput = z.object({
  roomId: z.uuid(),
  offeringId: z.uuid(),
  date: z.iso.date(),
  start: z.iso.datetime({ offset: true }),
  minutes: z.coerce.number().int().positive().optional(),
  addonIds: z.array(z.uuid()).max(10).default([]),
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(6).max(24),
  email: z.string().trim().pipe(z.email().max(120)),
  note: z.string().trim().max(500).optional(),
});
export type HoldInput = z.infer<typeof HoldInput>;

export type HoldError =
  | "invalid" | "phone" | "offering" | "duration" | "slot" | "pricing" | "slot_taken" | "unavailable" | "limit";

export type HoldPlan = {
  row: {
    studio_id: string; room_id: string; offering_id: string; during: string; status: "hold"; source: "online";
    guest_name: string; guest_phone: string; guest_email: string; guest_note: string | null; currency: Currency;
    total_minor: number; deposit_minor: number; price_snapshot: Json; refund_rule_snapshot: Json; hold_expires_at: string;
  };
  quote: Quote;
  start: Date;
  end: Date;
};

export type HoldContext = {
  studio: StudioRules & { id: string; country: string; currency: Currency; deposit_percent: number; refund_rule: Json };
  roomIds: string[];
  offerings: PublicOffering[];
  addons: AddonPrice[];
  hours: OpeningWindow[];
  busy: Busy[];
  now: Date;
  /** From the payment account (holdMinutesFor): minutes for online checkout, hours for manual deposits. */
  holdMinutes: number;
};

/** E.164 from what the guest typed; the studio's country is the default for local numbers. */
export function toE164(raw: string, country: string): string | null {
  const p = parsePhoneNumberFromString(raw, country as CountryCode);
  return p?.isValid() ? p.number : null;
}

/** Pure: re-checks everything the browser sent against the catalogue and the free slots, then prices it.
 *  The database still has the final word (no_double_booking). */
export function planHold(input: HoldInput, ctx: HoldContext): { ok: true; plan: HoldPlan } | { ok: false; error: HoldError } {
  const offering = ctx.offerings.find((o) => o.id === input.offeringId);
  if (!offering || !ctx.roomIds.includes(input.roomId) || (offering.roomId && offering.roomId !== input.roomId)) {
    return { ok: false, error: "offering" };
  }
  const minutes = sessionMinutes(offering, input.minutes);
  if (!minutes) return { ok: false, error: "duration" };

  const phone = toE164(input.phone, ctx.studio.country);
  if (!phone) return { ok: false, error: "phone" };

  const start = new Date(input.start);
  const slots = slotsFor({ date: input.date, roomId: input.roomId, minutes, rules: ctx.studio, hours: ctx.hours, busy: ctx.busy, now: ctx.now });
  const slot = slots.find((s) => s.start.getTime() === start.getTime());
  if (!slot) return { ok: false, error: "slot" };

  const addons = ctx.addons.filter((a) => input.addonIds.includes(a.id));
  let q: Quote;
  try {
    q = quote({ offering, addons, minutes, depositPercent: ctx.studio.deposit_percent, currency: ctx.studio.currency });
  } catch (e) {
    if (e instanceof PricingError) return { ok: false, error: "pricing" };
    throw e;
  }

  return {
    ok: true,
    plan: {
      quote: q, start: slot.start, end: slot.end,
      row: {
        studio_id: ctx.studio.id, room_id: input.roomId, offering_id: offering.id,
        during: toRange(slot.start, slot.end), status: "hold", source: "online",
        guest_name: input.name, guest_phone: phone, guest_email: input.email.toLowerCase(), guest_note: input.note || null,
        currency: ctx.studio.currency, total_minor: q.totalMinor, deposit_minor: q.depositMinor,
        price_snapshot: q as unknown as Json, refund_rule_snapshot: ctx.studio.refund_rule,
        hold_expires_at: holdExpiry(ctx.now, slot.start, ctx.holdMinutes).toISOString(),
      },
    },
  };
}

/** Postgres exclusion_violation: someone took the slot between the page load and the click. */
export const isSlotTaken = (error: { code?: string } | null) => error?.code === "23P01";

/** Anti-hoarding: one active hold per phone or email per studio, and at most HOLDS_PER_HOUR new holds an hour. */
export const HOLDS_PER_HOUR = 4;
export function holdLimitReached(recent: { status: string; hold_expires_at: string | null; created_at: string }[], now: Date): boolean {
  const active = recent.some((b) => b.status === "hold" && b.hold_expires_at && Date.parse(b.hold_expires_at) > now.getTime());
  const lastHour = recent.filter((b) => Date.parse(b.created_at) > now.getTime() - 3_600_000).length;
  return active || lastHour >= HOLDS_PER_HOUR;
}

/** PostgREST filter for the limit check: bookings from the last hour, plus any hold still running however old it is
 *  (manual holds last hours, so the hour window alone would let a guest stack them). */
export function recentHoldsFilter(now: Date): string {
  const hourAgo = new Date(now.getTime() - 3_600_000).toISOString();
  return `created_at.gte.${hourAgo},and(status.eq.hold,hold_expires_at.gt.${now.toISOString()})`;
}
