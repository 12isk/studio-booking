import { describe, expect, it } from "vitest";
import { elapsedMinutes, isoWeekday, localDateOf, localToUtc, parseRange, toRange } from "@/lib/time";

describe("localToUtc", () => {
  it("Abidjan is UTC+0 all year", () => {
    expect(localToUtc("2027-01-10", 600, "Africa/Abidjan")?.toISOString()).toBe("2027-01-10T10:00:00.000Z");
    expect(localToUtc("2027-07-10", 600, "Africa/Abidjan")?.toISOString()).toBe("2027-07-10T10:00:00.000Z");
  });
  it("Paris winter is UTC+1, summer UTC+2", () => {
    expect(localToUtc("2027-01-10", 600, "Europe/Paris")?.toISOString()).toBe("2027-01-10T09:00:00.000Z");
    expect(localToUtc("2027-07-10", 600, "Europe/Paris")?.toISOString()).toBe("2027-07-10T08:00:00.000Z");
  });
  it("returns null for 02:30 on 2027-03-28 in Paris (spring forward)", () => {
    expect(localToUtc("2027-03-28", 150, "Europe/Paris")).toBeNull();
    expect(localToUtc("2027-03-28", 180, "Europe/Paris")?.toISOString()).toBe("2027-03-28T01:00:00.000Z");
  });
  it("uses the later instant for the repeated 02:30 on 2027-10-31 in Paris", () => {
    expect(localToUtc("2027-10-31", 150, "Europe/Paris")?.toISOString()).toBe("2027-10-31T01:30:00.000Z");
  });
  it("handles minutes past midnight", () => {
    expect(localToUtc("2027-01-10", 1500, "Africa/Abidjan")?.toISOString()).toBe("2027-01-11T01:00:00.000Z");
  });
});

describe("helpers", () => {
  it("isoWeekday", () => {
    expect(isoWeekday("2027-03-28")).toBe(7); // Sunday
    expect(isoWeekday("2027-03-29")).toBe(1);
  });
  it("localDateOf crosses midnight correctly", () => {
    expect(localDateOf(new Date("2027-07-10T23:30:00Z"), "Europe/Paris")).toBe("2027-07-11");
    expect(localDateOf(new Date("2027-07-10T23:30:00Z"), "Africa/Abidjan")).toBe("2027-07-10");
  });
  it("elapsedMinutes is real time", () => {
    const s = localToUtc("2027-03-28", 60, "Europe/Paris")!;  // 01:00 local
    const e = localToUtc("2027-03-28", 240, "Europe/Paris")!; // 04:00 local
    expect(elapsedMinutes(s, e)).toBe(120); // 3 wall-clock hours, 2 real hours
  });
  it("round-trips Postgres ranges", () => {
    const r = parseRange('["2027-01-10 10:00:00+00","2027-01-10 12:00:00+00")');
    expect(r.start.toISOString()).toBe("2027-01-10T10:00:00.000Z");
    expect(toRange(r.start, r.end)).toBe("[2027-01-10T10:00:00.000Z,2027-01-10T12:00:00.000Z)");
  });
});

import { wallMinutes } from "@/lib/time";
describe("wallMinutes", () => {
  it("matches the wall clock on both DST Sundays in Paris", () => {
    expect(wallMinutes("2027-03-28", new Date("2027-03-28T12:00:00Z"), "Europe/Paris")).toBe(14 * 60);
    expect(wallMinutes("2027-10-31", new Date("2027-10-31T13:00:00Z"), "Europe/Paris")).toBe(14 * 60);
  });
  it("counts past midnight as minutes after 24:00", () => {
    expect(wallMinutes("2027-01-16", new Date("2027-01-17T01:30:00Z"), "Africa/Abidjan")).toBe(25 * 60 + 30);
  });
});
