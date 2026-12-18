import { describe, expect, it } from "vitest";
import { ManualBooking, manualPrice, staffDays } from "@/lib/manual";
import type { AddonPrice, OfferingPrice } from "@/lib/pricing";

const hourly: OfferingPrice = { id: "o1", name: "Enregistrement", kind: "hourly", priceMinor: 20000, durationMinutes: null, minMinutes: 60, maxMinutes: null };
const pack: OfferingPrice = { id: "o2", name: "Pack 3 h", kind: "block", priceMinor: 55000, durationMinutes: 180, minMinutes: null, maxMinutes: null };
const engineer: AddonPrice = { id: "a1", name: "Ingénieur son", perHour: true, priceMinor: 5000 };
const beat: AddonPrice = { id: "a2", name: "Beat", perHour: false, priceMinor: 10000 };

describe("manualPrice", () => {
  it("hourly bills the real minutes, per-hour extras too", () => {
    const p = manualPrice(hourly, [engineer, beat], 150);
    expect(p.lines.map((l) => l.amountMinor)).toEqual([50000, 12500, 10000]);
    expect(p.totalMinor).toBe(72500);
  });
  it("block keeps its flat price even on a custom length", () => {
    expect(manualPrice(pack, [], 240).totalMinor).toBe(55000);
  });
  it("no extras, no extra lines", () => {
    expect(manualPrice(hourly, [], 60)).toEqual({ lines: [{ label: "Enregistrement", amountMinor: 20000, kind: "offering" }], totalMinor: 20000 });
  });
});

const base = {
  roomId: "6f1c2a3e-1111-4a5b-8c9d-000000000001",
  offeringId: "6f1c2a3e-1111-4a5b-8c9d-000000000002",
  start: "2026-12-19T19:00:00.000Z",
  end: "2026-12-19T23:00:00.000Z",
  name: "Kader Touré", phone: "0701020304", email: "", status: "confirmed", price: "", note: "",
};

describe("ManualBooking", () => {
  it("accepts a service, a UTC span and extras", () => {
    const r = ManualBooking.safeParse({ ...base, addonIds: ["6f1c2a3e-1111-4a5b-8c9d-000000000003"] });
    expect(r.success).toBe(true);
    expect(r.data?.addonIds).toHaveLength(1);
  });
  it("extras default to none and the price may be left to the service", () => {
    const r = ManualBooking.parse(base);
    expect(r.addonIds).toEqual([]);
    expect(r.price).toBe("");
  });
  it("refuses an end before the start, or a session over 24 h", () => {
    expect(ManualBooking.safeParse({ ...base, end: "2026-12-19T18:00:00.000Z" }).success).toBe(false);
    expect(ManualBooking.safeParse({ ...base, end: "2026-12-20T19:30:00.000Z" }).success).toBe(false);
  });
  it("needs a service", () => {
    expect(ManualBooking.safeParse({ ...base, offeringId: "" }).success).toBe(false);
  });
});

describe("staffDays", () => {
  it("lists n local dates from today, across a month end", () => {
    expect(staffDays("2026-12-30", 4)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});
