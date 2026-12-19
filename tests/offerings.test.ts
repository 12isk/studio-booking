import { describe, expect, it } from "vitest";
import { bookable, AddonInput, OfferingInput, addonRow, offeringRow } from "@/lib/offerings";

const parse = (o: Record<string, unknown>) => OfferingInput.safeParse({ roomId: "", description: "", ...o });

describe("OfferingInput", () => {
  it("hourly: price per hour, optional min and max", () => {
    const r = parse({ name: "Enregistrement / heure", kind: "hourly", price: "20000", minHours: "1", maxHours: "" });
    expect(r.success).toBe(true);
    expect(offeringRow(r.data!, "XOF")).toMatchObject({ kind: "hourly", price_minor: 20000, duration_minutes: null, min_minutes: 60, max_minutes: null, room_id: null });
  });
  it("block needs a duration", () => {
    expect(parse({ name: "Pack 3 heures", kind: "block", price: "55000", hours: "" }).success).toBe(false);
    const r = parse({ name: "Pack 3 heures", kind: "block", price: "55000", hours: "3", minHours: "2" });
    expect(offeringRow(r.data!, "XOF")).toMatchObject({ duration_minutes: 180, min_minutes: null, price_minor: 55000 });
  });
  it("EUR prices go to cents", () => {
    const r = parse({ name: "Session", kind: "hourly", price: "45.5" });
    expect(offeringRow(r.data!, "EUR").price_minor).toBe(4550);
  });
  it("rejects odd durations and min above max", () => {
    expect(parse({ name: "Mix", kind: "service", price: "1", hours: "1.1" }).success).toBe(false);
    expect(parse({ name: "Session", kind: "hourly", price: "1", minHours: "4", maxHours: "2" }).success).toBe(false);
  });
});

describe("AddonInput", () => {
  it("checkbox maps to per hour", () => {
    expect(addonRow(AddonInput.parse({ name: "Ingénieur son", price: "5000", perHour: "on" }), "XOF")).toEqual({ name: "Ingénieur son", per_hour: true, price_minor: 5000 });
    expect(AddonInput.parse({ name: "Beat", price: "10000" }).perHour).toBe(false);
  });
});

describe("bookable", () => {
  it("leaves out a service tied to a hidden room: guests could not pick a room for it", () => {
    const list = [{ id: "a", roomId: null }, { id: "b", roomId: "r1" }, { id: "c", roomId: "hidden" }];
    expect(bookable(list, [{ id: "r1" }]).map((o) => o.id)).toEqual(["a", "b"]);
  });
});
