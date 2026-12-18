import { describe, expect, it } from "vitest";
import { deadlineLabel, groupHours, holdLabel, offeringPrice, openState } from "@/lib/format";
import { fr } from "@/lib/i18n/fr";

const w = (weekday: number, s: number, e: number) => ({ weekday, startMinute: s * 60, endMinute: e * 60 });

describe("groupHours", () => {
  it("groups consecutive days with the same windows", () => {
    const hours = [1, 2, 3, 4, 5, 6].map((d) => w(d, 10, 22)).concat(w(7, 14, 20));
    expect(groupHours(hours, fr.weekdays)).toEqual([
      { days: "Lundi – Samedi", text: "10:00–22:00" },
      { days: "Dimanche", text: "14:00–20:00" },
    ]);
  });
  it("keeps closed days as their own group", () => {
    const g = groupHours([w(1, 9, 18), w(3, 9, 18)], fr.weekdays);
    expect(g.map((x) => x.text)).toEqual(["09:00–18:00", null, "09:00–18:00", null]);
    expect(g[3].days).toBe("Jeudi – Dimanche");
  });
});

describe("openState", () => {
  const hours = [w(1, 10, 22), w(5, 18, 26)];
  it("open inside a window", () => expect(openState(hours, 1, 15 * 60)).toEqual({ open: true, until: 22 * 60 }));
  it("closed before opening shows the opening time", () => expect(openState(hours, 1, 8 * 60)).toEqual({ open: false, opensAt: 10 * 60 }));
  it("closed after the last window", () => expect(openState(hours, 1, 23 * 60)).toEqual({ open: false, opensAt: null }));
  it("a Friday night window still counts early Saturday", () => expect(openState(hours, 6, 60)).toEqual({ open: true, until: 120 }));
});

describe("offeringPrice", () => {
  it("uses one slash format for hourly and blocks", () => {
    const base = { id: "x", name: "x", roomId: null, description: null, minMinutes: null, maxMinutes: null };
    expect(offeringPrice({ ...base, kind: "hourly", priceMinor: 10000, durationMinutes: null }, "XOF", "fr", fr.booking)).toMatch(/\/ h$/);
    expect(offeringPrice({ ...base, kind: "block", priceMinor: 35000, durationMinutes: 240 }, "XOF", "fr", fr.booking)).toMatch(/\/ 4 h$/);
  });
});

describe("holdLabel", () => {
  const t = fr.booking;
  it("short holds read in minutes", () => expect(holdLabel(10, t)).toBe("10 min"));
  it("whole hours read in hours", () => expect(holdLabel(720, t)).toBe("12 h"));
  it("mixed holds read hours and minutes", () => expect(holdLabel(90, t)).toBe("1 h 30"));
});

describe("deadlineLabel", () => {
  const now = new Date("2027-01-16T09:00:00Z");
  it("same day in the studio: time only", () =>
    expect(deadlineLabel(new Date("2027-01-16T21:00:00Z"), now, "Africa/Abidjan", "fr")).toBe("21:00"));
  it("another day: weekday, date and time", () =>
    expect(deadlineLabel(new Date("2027-01-17T09:30:00Z"), now, "Africa/Abidjan", "fr")).toBe("dim. 17 janv., 09:30"));
  it("uses the studio time zone, not UTC", () =>
    expect(deadlineLabel(new Date("2027-01-16T23:30:00Z"), now, "Europe/Paris", "fr")).toBe("dim. 17 janv., 00:30"));
});
