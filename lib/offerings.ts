import { z } from "zod";
import { MINOR_PER_UNIT, type Currency } from "@/lib/money";

// Studio price list editing: form input -> offering/add-on rows. Pure, so it is unit tested.

const optionalNumber = z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().positive().max(24).optional());
const quarterHours = (h: number) => Number.isInteger(h * 4);

export const OfferingInput = z
  .object({
    id: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.uuid().optional()),
    name: z.string().trim().min(2).max(80),
    kind: z.enum(["hourly", "block", "service"]),
    price: z.coerce.number().min(0).max(100_000_000),
    hours: optionalNumber,
    minHours: optionalNumber,
    maxHours: optionalNumber,
    roomId: z.preprocess((v) => (v === "" || v == null ? null : v), z.uuid().nullable()),
    description: z.string().trim().max(240).optional().default(""),
  })
  .superRefine((o, ctx) => {
    if (o.kind !== "hourly" && !o.hours) ctx.addIssue({ code: "custom", path: ["hours"], message: "hours" });
    for (const k of ["hours", "minHours", "maxHours"] as const) {
      const v = o[k];
      if (v !== undefined && !quarterHours(v)) ctx.addIssue({ code: "custom", path: [k], message: "quarter" });
    }
    if (o.minHours && o.maxHours && o.minHours > o.maxHours) ctx.addIssue({ code: "custom", path: ["maxHours"], message: "range" });
  });
export type OfferingInput = z.infer<typeof OfferingInput>;

export function offeringRow(o: OfferingInput, currency: Currency) {
  const minutes = (h?: number) => (h ? Math.round(h * 60) : null);
  const hourly = o.kind === "hourly";
  return {
    name: o.name,
    kind: o.kind,
    price_minor: Math.round(o.price * MINOR_PER_UNIT[currency]),
    duration_minutes: hourly ? null : minutes(o.hours),
    min_minutes: hourly ? minutes(o.minHours) : null,
    max_minutes: hourly ? minutes(o.maxHours) : null,
    room_id: o.roomId,
    description: o.description || null,
  };
}

export const AddonInput = z.object({
  id: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.uuid().optional()),
  name: z.string().trim().min(2).max(80),
  price: z.coerce.number().min(0).max(100_000_000),
  perHour: z.preprocess((v) => v === "on" || v === true, z.boolean()),
});
export type AddonInput = z.infer<typeof AddonInput>;

export const addonRow = (a: AddonInput, currency: Currency) => ({
  name: a.name, per_hour: a.perHour, price_minor: Math.round(a.price * MINOR_PER_UNIT[currency]),
});

/** Minor units back to the number shown in the form (XOF: as is; EUR: euros). */
export const toUnits = (minor: number, currency: Currency) => minor / MINOR_PER_UNIT[currency];

/** Rooms a service can be tied to: the active ones, plus the hidden one it already has. Without that one the form
 *  would fall back to "any room" and a simple price change would open the service to every room. */
export const roomChoices = <T extends { id: string; is_active: boolean }>(rooms: T[], current: string): T[] =>
  rooms.filter((r) => r.is_active || r.id === current);

/** What guests can book: a service tied to a hidden room has no room to pick, so it is left out. */
export const bookable = <T extends { roomId: string | null }>(offerings: T[], rooms: { id: string }[]): T[] =>
  offerings.filter((o) => !o.roomId || rooms.some((r) => r.id === o.roomId));
