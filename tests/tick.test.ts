import { describe, expect, it } from "vitest";
import { afterSend, bearerOk, digestTarget, reminderDue } from "@/lib/tick";

const d = (s: string) => new Date(s);
const start = d("2027-01-10T14:00:00Z");
const early = d("2027-01-07T10:00:00Z");
const none = { send: null, stamp24: false, stamp2: false };
const due = (now: string, o: { createdAt?: Date; confirmedAt?: Date | null; sent24?: boolean; sent2?: boolean } = {}) =>
  reminderDue({ start, createdAt: o.createdAt ?? early, confirmedAt: o.confirmedAt ?? null,
    sent24: o.sent24 ?? false, sent2: o.sent2 ?? false }, d(now));

describe("reminderDue", () => {
  it("does nothing more than 24 h before", () => {
    expect(due("2027-01-09T13:55:00Z")).toEqual(none);
  });
  it("sends the 24 h reminder at exactly 24 h", () => {
    expect(due("2027-01-09T14:00:00Z")).toEqual({ send: "booking_reminder", stamp24: true, stamp2: false });
  });
  it("waits between the two reminders", () => {
    expect(due("2027-01-10T11:00:00Z", { sent24: true })).toEqual(none);
  });
  it("sends the 2 h reminder at exactly 2 h", () => {
    expect(due("2027-01-10T12:00:00Z", { sent24: true })).toEqual({ send: "booking_reminder_2h", stamp24: false, stamp2: true });
  });
  it("catches up with only the 2 h reminder when the 24 h one was missed", () => {
    expect(due("2027-01-10T13:00:00Z")).toEqual({ send: "booking_reminder_2h", stamp24: true, stamp2: true });
  });
  it("skips the 24 h reminder for a booking made 3 h ahead", () => {
    expect(due("2027-01-10T12:00:00Z", { createdAt: d("2027-01-10T11:00:00Z") }))
      .toEqual({ send: "booking_reminder_2h", stamp24: true, stamp2: true });
  });
  it("sends nothing for a booking made 30 min ahead, but stamps both", () => {
    expect(due("2027-01-10T13:35:00Z", { createdAt: d("2027-01-10T13:30:00Z") }))
      .toEqual({ send: null, stamp24: true, stamp2: true });
  });
  it("a request approved 10 h before gets no 24 h reminder (counts from confirmation, not the request)", () => {
    expect(due("2027-01-10T04:05:00Z", { confirmedAt: d("2027-01-10T04:00:00Z") }))
      .toEqual({ send: null, stamp24: true, stamp2: false });
  });
  it("a request approved 1 h before gets no 2 h reminder either", () => {
    expect(due("2027-01-10T13:05:00Z", { confirmedAt: d("2027-01-10T13:00:00Z") }))
      .toEqual({ send: null, stamp24: true, stamp2: true });
  });
  it("still sends the 24 h reminder up to 20 h before", () => {
    expect(due("2027-01-09T18:00:00Z")).toEqual({ send: "booking_reminder", stamp24: true, stamp2: false });
  });
  it("drops a 24 h reminder that would go out late (tick outage): « demain » would be wrong", () => {
    expect(due("2027-01-09T18:01:00Z")).toEqual({ send: null, stamp24: true, stamp2: false });
    expect(due("2027-01-10T09:00:00Z")).toEqual({ send: null, stamp24: true, stamp2: false });
  });
  it("sends nothing once the session started", () => {
    expect(due("2027-01-10T14:00:00Z")).toEqual(none);
  });
  it("sends nothing when both went", () => {
    expect(due("2027-01-10T13:00:00Z", { sent24: true, sent2: true })).toEqual(none);
  });
});

describe("digestTarget", () => {
  it("Abidjan: due from 18:00 local, once a day", () => {
    expect(digestTarget(d("2027-01-10T17:59:00Z"), "Africa/Abidjan", null)).toBeNull();
    expect(digestTarget(d("2027-01-10T18:00:00Z"), "Africa/Abidjan", null)).toEqual({ today: "2027-01-10", tomorrow: "2027-01-11" });
    expect(digestTarget(d("2027-01-10T18:00:00Z"), "Africa/Abidjan", "2027-01-10")).toBeNull();
    expect(digestTarget(d("2027-01-10T23:30:00Z"), "Africa/Abidjan", "2027-01-09")).toEqual({ today: "2027-01-10", tomorrow: "2027-01-11" });
  });
  it("Paris winter is 18:00 local, not UTC", () => {
    expect(digestTarget(d("2027-01-10T17:00:00Z"), "Europe/Paris", null)?.today).toBe("2027-01-10");
    expect(digestTarget(d("2027-01-10T16:59:00Z"), "Europe/Paris", null)).toBeNull();
  });
  it("Paris DST changes (last Sunday of March and October)", () => {
    expect(digestTarget(d("2027-03-27T17:00:00Z"), "Europe/Paris", null)).toEqual({ today: "2027-03-27", tomorrow: "2027-03-28" });
    expect(digestTarget(d("2027-03-28T16:00:00Z"), "Europe/Paris", null)?.today).toBe("2027-03-28");
    expect(digestTarget(d("2027-10-30T16:00:00Z"), "Europe/Paris", null)?.today).toBe("2027-10-30");
    expect(digestTarget(d("2027-10-31T17:00:00Z"), "Europe/Paris", null)?.today).toBe("2027-10-31");
    expect(digestTarget(d("2027-10-31T16:59:00Z"), "Europe/Paris", null)).toBeNull();
  });
  it("no late digest after midnight", () => {
    expect(digestTarget(d("2027-01-11T00:30:00Z"), "Africa/Abidjan", "2027-01-09")).toBeNull();
  });
});

describe("bearerOk", () => {
  it("accepts only the exact bearer secret", () => {
    expect(bearerOk("Bearer s3cret", "s3cret")).toBe(true);
    expect(bearerOk("Bearer s3cre", "s3cret")).toBe(false);
    expect(bearerOk("s3cret", "s3cret")).toBe(false);
    expect(bearerOk(null, "s3cret")).toBe(false);
  });
});

describe("afterSend", () => {
  it("stamps after a send that went through (or was skipped or deduped)", () => {
    expect(afterSend("sent", 0)).toEqual({ stamp: true, attempts: 0 });
    expect(afterSend("skipped", 1)).toEqual({ stamp: true, attempts: 1 });
    expect(afterSend("duplicate", 0)).toEqual({ stamp: true, attempts: 0 });
  });
  it("retries a failed send, and gives up on the 3rd failure", () => {
    expect(afterSend("failed", 0)).toEqual({ stamp: false, attempts: 1 });
    expect(afterSend("failed", 1)).toEqual({ stamp: false, attempts: 2 });
    expect(afterSend("failed", 2)).toEqual({ stamp: true, attempts: 3 });
  });
});
