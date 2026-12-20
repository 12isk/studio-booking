import { beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, first, type Call } from "./fake-db";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("use the fake db"); } }));
vi.mock("@/lib/env", () => ({ appUrl: () => "http://app.test", env: {} }));
vi.mock("@/lib/email/send", () => ({ sendBookingEmail: vi.fn() }));
vi.mock("@/lib/booking-email", () => ({
  bookingEmailContext: vi.fn(async () => ({
    to: "g@example.invalid", locale: "fr", replyTo: null, fromName: "S",
    data: { studioName: "S", reference: "AB12", room: "A", dateLabel: "x", timeLabel: "y", depositMinor: 0, totalMinor: 0,
      currency: "XOF", guestName: "G", guestPhone: null },
  })),
}));

const { sendBookingEmail } = await import("@/lib/email/send");
const { runDigests, runExpiredRequests, runReminders } = await import("@/lib/reminders");
const send = vi.mocked(sendBookingEmail);
type Db = Parameters<typeof runExpiredRequests>[1];

const now = new Date("2027-01-10T18:30:00Z");
const studio = { id: "s1", name: "S", timezone: "Africa/Abidjan" };
let errors: unknown[][];
beforeEach(() => {
  send.mockReset();
  errors = [];
  vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => { errors.push(a); });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

const updates = (calls: Call[], table: string) =>
  calls.filter((c) => c.table === table && first(c) === "update").map((c) => arg(c, "update")?.[0]);

describe("runExpiredRequests", () => {
  const db = (attempts: number, updateError: unknown = null) => fakeDb((c) => {
    if (c.table === "bookings" && first(c) === "select")
      return { data: [{ id: "b1", studio_id: "s1", expiry_notify_attempts: attempts }] };
    if (c.table === "studios") return { data: studio };
    if (c.table === "refunds") return { data: { amount_minor: 0 } };
    if (c.table === "bookings" && first(c) === "update") return { error: updateError };
    return {};
  });

  it("counts a failed send and keeps the row for a retry", async () => {
    send.mockResolvedValue("failed");
    const { calls, client } = db(0);
    expect(await runExpiredRequests(now, client as unknown as Db)).toBe(0);
    expect(updates(calls, "bookings")).toEqual([{ expiry_notify_attempts: 1 }]);
  });
  it("gives up after the 3rd failure so a bad address can't block the queue", async () => {
    send.mockResolvedValue("failed");
    const { calls, client } = db(2);
    await runExpiredRequests(now, client as unknown as Db);
    expect(updates(calls, "bookings")).toEqual([{ expiry_notify_attempts: 3, expiry_notified_at: now.toISOString() }]);
  });
  it("logs a failed stamp update", async () => {
    send.mockResolvedValue("sent");
    const { client } = db(0, { message: "boom" });
    expect(await runExpiredRequests(now, client as unknown as Db)).toBe(1);
    expect(errors.some((e) => String(e[0]).includes("stamp"))).toBe(true);
  });
});

describe("runReminders", () => {
  it("logs a failed stamp update", async () => {
    send.mockResolvedValue("sent");
    const { client } = fakeDb((c) => {
      if (c.table === "rpc:due_reminder_candidates") return { data: [{
        id: "b1", studio_id: "s1", during: '["2027-01-11 17:00:00+00","2027-01-11 18:00:00+00")',
        created_at: "2027-01-01T00:00:00Z", confirmed_at: null, reminder_sent_at: null, reminder_2h_sent_at: null,
      }] };
      if (c.table === "studios") return { data: studio };
      if (c.table === "bookings") return { error: { message: "boom" } };
      return {};
    });
    expect(await runReminders(now, client as unknown as Db)).toEqual({ reminders24: 1, reminders2: 0 });
    expect(errors.some((e) => String(e[0]).includes("stamp"))).toBe(true);
  });
});

describe("runDigests", () => {
  const live = { id: "s1", slug: "s", name: "S", timezone: "Africa/Abidjan", locale: "fr",
    contact_email: "studio@example.invalid", digest_sent_on: "2027-01-09" };

  it("gives the day back and logs when tomorrow's bookings can't be read", async () => {
    const { calls, client } = fakeDb((c) => {
      if (c.table === "studios" && first(c) === "select") return { data: [live] };
      if (c.table === "studios" && first(c) === "update") return { data: [{ id: "s1" }] };
      if (c.table === "bookings") return { error: { message: "boom" } };
      return {};
    });
    expect(await runDigests(now, client as unknown as Db)).toBe(0);
    expect(send).not.toHaveBeenCalled();
    expect(updates(calls, "studios")).toEqual([{ digest_sent_on: "2027-01-10" }, { digest_sent_on: "2027-01-09" }]);
    expect(errors.some((e) => String(e[0]).includes("digest"))).toBe(true);
  });
  it("handles at most 50 studios per tick, oldest digest first", async () => {
    const { calls, client } = fakeDb(() => ({ data: [] }));
    await runDigests(now, client as unknown as Db);
    const q = calls.find((c) => c.table === "studios" && first(c) === "select")!;
    expect(arg(q, "limit")).toEqual([50]);
    expect(arg(q, "order")).toEqual(["digest_sent_on", { ascending: true, nullsFirst: true }]);
  });
});
