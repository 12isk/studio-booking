import { describe, expect, it } from "vitest";
import { planHold, recentHoldsFilter, toE164, type HoldContext, type HoldInput } from "@/lib/booking";
import { durationChoices, sessionMinutes } from "@/lib/availability";

const ROOM = "5b0d1e2a-0000-4000-8000-00000000b001";
const OTHER_ROOM = "5b0d1e2a-0000-4000-8000-00000000b002";
const HOURLY = "5b0d1e2a-0000-4000-8000-00000000c001";
const BLOCK = "5b0d1e2a-0000-4000-8000-00000000c002";
const ENGINEER = "5b0d1e2a-0000-4000-8000-00000000d001";

const ctx: HoldContext = {
  studio: {
    id: "5b0d1e2a-0000-4000-8000-00000000a001", country: "CI", currency: "XOF", deposit_percent: 30,
    refund_rule: { tiers: [] }, timezone: "Africa/Abidjan", slot_step_minutes: 30, lead_time_minutes: 120,
    horizon_days: 60, buffer_minutes: 30,
  },
  roomIds: [ROOM, OTHER_ROOM],
  offerings: [
    { id: HOURLY, name: "Session", kind: "hourly", priceMinor: 10_000, durationMinutes: null, minMinutes: 120, maxMinutes: 720, roomId: null, description: null },
    { id: BLOCK, name: "Bloc 4h", kind: "block", priceMinor: 35_000, durationMinutes: 240, minMinutes: null, maxMinutes: null, roomId: OTHER_ROOM, description: null },
  ],
  addons: [{ id: ENGINEER, name: "Ingénieur", perHour: true, priceMinor: 5_000 }],
  hours: [{ weekday: 6, startMinute: 600, endMinute: 1320, roomId: null }], // Saturday 10:00-22:00
  busy: [{ start: new Date("2027-01-16T14:00:00Z"), end: new Date("2027-01-16T16:30:00Z") }],
  now: new Date("2027-01-10T12:00:00Z"),
  holdMinutes: 10,
};

const base: HoldInput = {
  roomId: ROOM, offeringId: HOURLY, date: "2027-01-16", start: "2027-01-16T10:00:00Z", minutes: 180,
  addonIds: [ENGINEER], name: "Kader Touré", phone: "07 07 07 07 07", email: "Kader@Example.com",
};

describe("planHold", () => {
  it("caps a long hold at the session start", () => {
    const r = planHold(base, { ...ctx, holdMinutes: 720, now: new Date("2027-01-16T07:00:00Z") });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.row.hold_expires_at).toBe("2027-01-16T10:00:00.000Z");
  });

  it("prices a free hourly slot with an add-on and builds the hold row", () => {
    const r = planHold(base, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.plan.quote.totalMinor).toBe(45_000);
    expect(r.plan.row.deposit_minor).toBe(13_500);
    expect(r.plan.row.guest_phone).toBe("+2250707070707");
    expect(r.plan.row.guest_email).toBe("kader@example.com");
    expect(r.plan.row.during).toBe("[2027-01-16T10:00:00.000Z,2027-01-16T13:00:00.000Z)");
    expect(r.plan.row.hold_expires_at).toBe("2027-01-10T12:10:00.000Z");
  });
  it("rejects a slot that overlaps a busy range (buffer included)", () => {
    expect(planHold({ ...base, start: "2027-01-16T11:00:00Z" }, ctx)).toEqual({ ok: false, error: "slot" });
  });
  it("rejects a start time the guest made up", () => {
    expect(planHold({ ...base, start: "2027-01-16T10:10:00Z" }, ctx)).toEqual({ ok: false, error: "slot" });
  });
  it("rejects an offering tied to another room", () => {
    expect(planHold({ ...base, offeringId: BLOCK }, ctx)).toEqual({ ok: false, error: "offering" });
  });
  it("rejects an hourly duration under the minimum", () => {
    expect(planHold({ ...base, minutes: 60 }, ctx)).toEqual({ ok: false, error: "duration" });
  });
  it("rejects a phone number that is not valid", () => {
    expect(planHold({ ...base, phone: "12" }, ctx)).toEqual({ ok: false, error: "phone" });
  });
  it("ignores add-on ids that are not in the catalogue", () => {
    const r = planHold({ ...base, addonIds: ["5b0d1e2a-0000-4000-8000-00000000dfff"] }, ctx);
    expect(r.ok && r.plan.quote.totalMinor).toBe(30_000);
  });
});

describe("phones and durations", () => {
  it("normalises French and Ivorian numbers", () => {
    expect(toE164("06 12 34 56 78", "FR")).toBe("+33612345678");
    expect(toE164("+225 01 02 03 04 05", "FR")).toBe("+2250102030405");
  });
  it("offers hourly durations from the minimum, block = its fixed length", () => {
    expect(durationChoices({ kind: "hourly", durationMinutes: null, minMinutes: 120, maxMinutes: 360 })).toEqual([120, 180, 240, 300, 360]);
    expect(sessionMinutes({ kind: "block", durationMinutes: 240, minMinutes: null, maxMinutes: null }, 60)).toBe(240);
  });
});

import { localSpan } from "@/lib/manual";
describe("localSpan", () => {
  it("handles sessions past midnight in Abidjan", () => {
    const s = localSpan("2027-01-16", "22:00", "02:00", "Africa/Abidjan")!;
    expect(s.start.toISOString()).toBe("2027-01-16T22:00:00.000Z");
    expect(s.end.toISOString()).toBe("2027-01-17T02:00:00.000Z");
  });
  it("uses Paris summer time", () => {
    const s = localSpan("2027-07-01", "10:00", "12:30", "Europe/Paris")!;
    expect(s.start.toISOString()).toBe("2027-07-01T08:00:00.000Z");
    expect(s.end.toISOString()).toBe("2027-07-01T10:30:00.000Z");
  });
  it("returns null for a start inside the spring-forward gap", () => {
    expect(localSpan("2027-03-28", "02:30", "04:00", "Europe/Paris")).toBeNull();
  });
});

import { holdLimitReached } from "@/lib/booking";
import { localSpanChecked } from "@/lib/manual";
describe("hold limits and manual spans", () => {
  const now = new Date("2027-01-10T12:00:00Z");
  it("blocks a second active hold and a fifth hold in an hour", () => {
    expect(holdLimitReached([{ status: "hold", hold_expires_at: "2027-01-10T12:05:00Z", created_at: "2027-01-10T11:55:00Z" }], now)).toBe(true);
    const expired = { status: "expired", hold_expires_at: "2027-01-10T11:10:00Z", created_at: "2027-01-10T11:30:00Z" };
    expect(holdLimitReached([expired, expired, expired], now)).toBe(false);
    expect(holdLimitReached([expired, expired, expired, expired], now)).toBe(true);
  });
  it("tells same-time and DST-gap apart", () => {
    expect(localSpanChecked("2027-01-16", "10:00", "10:00", "Africa/Abidjan")).toEqual({ error: "sameTime" });
    expect(localSpanChecked("2027-03-28", "02:30", "04:00", "Europe/Paris")).toEqual({ error: "dstGap" });
  });
});

describe("recentHoldsFilter", () => {
  it("reads the last hour plus every hold still running, whatever its age", () => {
    const now = new Date("2027-01-10T12:00:00Z");
    expect(recentHoldsFilter(now)).toBe(
      "created_at.gte.2027-01-10T11:00:00.000Z,and(status.eq.hold,hold_expires_at.gt.2027-01-10T12:00:00.000Z)",
    );
  });
});
