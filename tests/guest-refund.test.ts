import { describe, expect, it } from "vitest";
import { guestRefund, refundPercent, refundRuleLines, RefundRule } from "@/lib/guest-refund";

const DEFAULT = RefundRule.parse({
  tiers: [
    { hours_before: 48, percent: 100 },
    { hours_before: 24, percent: 50 },
    { hours_before: 0, percent: 0 },
  ],
});
const HOUR = 3_600_000;
const now = new Date("2027-03-01T10:00:00Z");
const at = (hours: number) => new Date(now.getTime() + hours * HOUR);

describe("refundPercent", () => {
  it("matches the SQL case table (tier boundaries go to the higher refund)", () => {
    expect([72, 48, 47.99, 24, 23.99, 0].map((h) => refundPercent(DEFAULT, h))).toEqual([100, 100, 50, 50, 0, 0]);
  });

  it("does not depend on tier order", () => {
    const shuffled = { tiers: [DEFAULT.tiers[2], DEFAULT.tiers[0], DEFAULT.tiers[1]] };
    expect([72, 48, 47.99, 24, 23.99, 0].map((h) => refundPercent(shuffled, h))).toEqual([100, 100, 50, 50, 0, 0]);
  });
});

describe("guestRefund", () => {
  const base = { now, paidMinor: 6000, snapshot: DEFAULT, studioRule: DEFAULT };

  it("applies the snapshot tier to a confirmed booking", () => {
    expect(guestRefund({ ...base, status: "confirmed", start: at(47) })).toEqual({ percent: 50, amountMinor: 3000 });
  });

  it("refunds a request the studio has not accepted in full", () => {
    expect(guestRefund({ ...base, status: "pending_approval", start: at(2) })).toEqual({ percent: 100, amountMinor: 6000 });
  });

  it("falls back to the studio rule when the snapshot has no tiers", () => {
    expect(guestRefund({ ...base, snapshot: [], status: "confirmed", start: at(30) })).toEqual({ percent: 50, amountMinor: 3000 });
  });

  it("rounds the amount down to a whole minor unit", () => {
    expect(guestRefund({ ...base, paidMinor: 3333, status: "confirmed", start: at(30) }).amountMinor).toBe(1666);
  });

  it("gives nothing once the session started or for a hold", () => {
    expect(guestRefund({ ...base, status: "confirmed", start: at(-1) })).toEqual({ percent: 0, amountMinor: 0 });
    expect(guestRefund({ ...base, status: "hold", start: at(72) })).toEqual({ percent: 0, amountMinor: 0 });
  });
});

describe("refundRuleLines", () => {
  it("states the default rule tier by tier", () => {
    expect(refundRuleLines(DEFAULT, "fr")).toEqual(["Plus de 48 h avant : 100 %", "24 à 48 h avant : 50 %", "Moins de 24 h avant : 0 %"]);
    expect(refundRuleLines(DEFAULT, "en")).toEqual(["More than 48 h before: 100%", "24 to 48 h before: 50%", "Less than 24 h before: 0%"]);
  });

  it("says full refund until the start for a single 100 % tier", () => {
    expect(refundRuleLines({ tiers: [{ hours_before: 0, percent: 100 }] }, "fr")).toEqual(["Remboursement intégral jusqu'au début"]);
  });

  it("adds a 0 % line when the last tier does not reach the start", () => {
    expect(refundRuleLines({ tiers: [{ hours_before: 24, percent: 100 }] }, "fr")).toEqual(["Plus de 24 h avant : 100 %", "Moins de 24 h avant : 0 %"]);
  });
});
