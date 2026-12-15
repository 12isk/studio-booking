import { describe, expect, it } from "vitest";
import { generateSlots, type SlotRequest } from "@/lib/slots";

const ROOM = "room-1";
const base = (over: Partial<SlotRequest>): SlotRequest => ({
  date: "2027-01-11", // Monday
  timeZone: "Africa/Abidjan",
  roomId: ROOM,
  hours: [{ weekday: 1, startMinute: 600, endMinute: 1320, roomId: null }], // 10:00-22:00
  busy: [],
  durationMinutes: 120,
  stepMinutes: 60,
  bufferMinutes: 0,
  leadTimeMinutes: 0,
  horizonDays: 60,
  now: new Date("2027-01-01T00:00:00Z"),
  ...over,
});
const hhmm = (d: Date) => d.toISOString().slice(11, 16);

describe("generateSlots", () => {
  it("fills the window on the step grid and stops when the session no longer fits", () => {
    const s = generateSlots(base({}));
    expect(s.map((x) => hhmm(x.start))).toEqual(
      ["10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00"],
    );
  });

  it("is empty on a closed day", () => {
    expect(generateSlots(base({ date: "2027-01-12" }))).toEqual([]);
  });

  it("ignores hours that belong to another room", () => {
    const hours = [{ weekday: 1, startMinute: 600, endMinute: 720, roomId: "room-2" }];
    expect(generateSlots(base({ hours }))).toEqual([]);
  });

  it("respects busy ranges and the new booking's buffer", () => {
    const busy = [{ start: new Date("2027-01-11T14:00:00Z"), end: new Date("2027-01-11T16:30:00Z") }];
    const s = generateSlots(base({ busy, bufferMinutes: 30 })).map((x) => hhmm(x.start));
    // 12:00 would end 14:00 + 30 min buffer -> overlaps; 16:00 starts inside busy
    expect(s).toEqual(["10:00", "11:00", "17:00", "18:00", "19:00", "20:00"]);
  });

  it("applies lead time and horizon", () => {
    const now = new Date("2027-01-11T12:30:00Z");
    expect(generateSlots(base({ now, leadTimeMinutes: 120 }))[0].start.toISOString()).toBe("2027-01-11T15:00:00.000Z");
    expect(generateSlots(base({ now: new Date("2026-11-01T00:00:00Z"), horizonDays: 60 }))).toEqual([]);
  });

  it("supports sessions that run past midnight", () => {
    const hours = [{ weekday: 1, startMinute: 1200, endMinute: 1560, roomId: null }]; // 20:00-02:00
    const s = generateSlots(base({ hours, durationMinutes: 240 }));
    expect(s.map((x) => x.start.toISOString())).toEqual([
      "2027-01-11T20:00:00.000Z", "2027-01-11T21:00:00.000Z", "2027-01-11T22:00:00.000Z",
    ]);
    expect(s.at(-1)!.end.toISOString()).toBe("2027-01-12T02:00:00.000Z");
  });

  it("skips the missing hour on 2027-03-28 in Paris and keeps real durations", () => {
    const s = generateSlots(base({
      date: "2027-03-28", timeZone: "Europe/Paris",
      hours: [{ weekday: 7, startMinute: 0, endMinute: 360, roomId: null }], // 00:00-06:00 local
      durationMinutes: 60, now: new Date("2027-03-01T00:00:00Z"),
    }));
    // local 00:00 (23:00Z), 01:00 (00:00Z), [02:00 missing], 03:00 (01:00Z), 04:00 (02:00Z); 05:00 would end at 06:00 = window end
    expect(s.map((x) => x.start.toISOString())).toEqual([
      "2027-03-27T23:00:00.000Z", "2027-03-28T00:00:00.000Z", "2027-03-28T01:00:00.000Z",
      "2027-03-28T02:00:00.000Z", "2027-03-28T03:00:00.000Z",
    ]);
    s.forEach((x) => expect(x.end.getTime() - x.start.getTime()).toBe(3_600_000));
  });

  it("handles the repeated hour on 2027-10-31 in Paris without duplicates", () => {
    const s = generateSlots(base({
      date: "2027-10-31", timeZone: "Europe/Paris",
      hours: [{ weekday: 7, startMinute: 0, endMinute: 300, roomId: null }], // 00:00-05:00 local = 6 real hours
      durationMinutes: 60, now: new Date("2027-10-01T00:00:00Z"),
    }));
    const starts = s.map((x) => x.start.getTime());
    expect(new Set(starts).size).toBe(starts.length);
    expect(s[0].start.toISOString()).toBe("2027-10-30T22:00:00.000Z"); // 00:00 CEST
    expect(s.at(-1)!.end.toISOString()).toBe("2027-10-31T04:00:00.000Z"); // 05:00 CET
  });
});
