import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, first, type Call } from "./fake-db";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("use the fake db"); } }));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test" }));
vi.mock("@/lib/email/send", () => ({ sendBookingEmail: vi.fn() }));
const { sendBookingEmail } = await import("@/lib/email/send");
const { alertsDue, runRefundAlerts } = await import("@/lib/refund-alerts");
type Db = Parameters<typeof runRefundAlerts>[1];
const send = vi.mocked(sendBookingEmail);

const now = new Date("2027-01-16T09:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);
const due = (h: number, studioAlerted = false, adminAlerted = false) =>
  alertsDue({ createdAt: hoursAgo(h), studioAlerted, adminAlerted }, now);

describe("alertsDue", () => {
  it("tells the studio after 48 h and us after 7 days, once each", () => {
    expect(due(47)).toEqual({ studio: false, admin: false });
    expect(due(48)).toEqual({ studio: true, admin: false });
    expect(due(60, true)).toEqual({ studio: false, admin: false });
    expect(due(167)).toEqual({ studio: true, admin: false });
    expect(due(168)).toEqual({ studio: true, admin: true });
    expect(due(168, true)).toEqual({ studio: false, admin: true });
    expect(due(500, true, true)).toEqual({ studio: false, admin: false });
  });
});

const refund = (id: string, over: object = {}) => ({
  id, studio_id: "s1", booking_id: `b-${id}`, amount_minor: 1200, status: "manual_required",
  created_at: hoursAgo(50).toISOString(), studio_alerted_at: null, admin_alerted_at: null, ...over,
});
function setup(refunds: ReturnType<typeof refund>[], contact: string | null = "studio@example.invalid") {
  return fakeDb((c) => {
    if (c.table === "refunds" && first(c) === "select") return { data: refunds };
    if (c.table === "studios") return { data: ["s1", "s2"].map((id) => ({ id, slug: id, name: `Studio ${id}`, locale: "fr", currency: "EUR", contact_email: contact })) };
    if (c.table === "bookings") return { data: refunds.map((r) => ({ id: r.booking_id, reference: `REF${r.id}`, guest_name: `Guest ${r.id}` })) };
    return {};
  });
}
const stamps = (calls: Call[]) => calls.filter((c) => first(c) === "update").map((c) => [arg(c, "update")?.[0], arg(c, "in")?.[1]]);

beforeEach(() => {
  vi.stubEnv("PLATFORM_ALERT_EMAIL", "platform@example.invalid");
  send.mockReset().mockResolvedValue("sent");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("runRefundAlerts", () => {
  it("reads only refunds over 0 that staff must handle and are 48 h old", async () => {
    const { client, calls } = setup([]);
    expect(await runRefundAlerts(now, client as Db)).toBe(0);
    expect(arg(calls[0], "in")).toEqual(["status", ["manual_required", "failed"]]);
    expect(arg(calls[0], "gt")).toEqual(["amount_minor", 0]);
    expect(arg(calls[0], "lte")).toEqual(["created_at", hoursAgo(48).toISOString()]);
    expect(send).not.toHaveBeenCalled();
  });
  it("sends one email per studio listing all its refunds, then stamps them", async () => {
    const { client, calls } = setup([refund("1"), refund("2"), refund("3", { studio_id: "s2" })]);
    expect(await runRefundAlerts(now, client as Db)).toBe(2);
    expect(send.mock.calls.map(([a]) => a.studioId)).toEqual(["s1", "s2"]);
    const { content, to, bookingId } = send.mock.calls[0][0];
    expect([to, bookingId]).toEqual(["studio@example.invalid", null]);
    for (const s of ["REF1", "REF2", "Guest 1", "https://app.test/d/s1/remboursements"]) expect(content.text).toContain(s);
    expect(content.text).not.toContain("REF3");
    expect(stamps(calls)).toEqual([
      [{ studio_alerted_at: now.toISOString() }, ["1", "2"]], [{ studio_alerted_at: now.toISOString() }, ["3"]],
    ]);
  });
  it("after 7 days also writes to the platform, without the guest's name", async () => {
    const { client, calls } = setup([refund("1", { created_at: hoursAgo(170).toISOString(), studio_alerted_at: "x" })]);
    expect(await runRefundAlerts(now, client as Db)).toBe(1);
    expect(send.mock.calls[0][0].to).toBe("platform@example.invalid");
    expect(send.mock.calls[0][0].content.text).toContain("REF1");
    expect(send.mock.calls[0][0].content.text).not.toContain("Guest 1");
    expect(stamps(calls)).toEqual([[{ admin_alerted_at: now.toISOString() }, ["1"]]]);
  });
  it("leaves the row for later without an address to write to", async () => {
    vi.stubEnv("PLATFORM_ALERT_EMAIL", "");
    const { client, calls } = setup([refund("1", { created_at: hoursAgo(170).toISOString() })], null);
    expect(await runRefundAlerts(now, client as Db)).toBe(0);
    expect(send).not.toHaveBeenCalled();
    expect(stamps(calls)).toHaveLength(0);
  });
  it.each(["failed", "skipped"] as const)("doesn't stamp when the send %s", async (result) => {
    send.mockResolvedValue(result);
    const { client, calls } = setup([refund("1")]);
    expect(await runRefundAlerts(now, client as Db)).toBe(0);
    expect(stamps(calls)).toHaveLength(0);
  });
});
