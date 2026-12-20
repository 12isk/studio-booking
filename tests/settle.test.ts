import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { arg, fakeDb, first, type Call } from "./fake-db";

vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test" }));
vi.mock("@/lib/email/send", () => ({ sendBookingEmail: vi.fn() }));
vi.mock("@/lib/booking-email", () => ({
  bookingEmailContext: vi.fn(async () => ({
    to: "g@example.invalid", locale: "fr", replyTo: "studio@example.invalid", fromName: "S",
    data: { studioName: "S", reference: "AB12", room: "A", dateLabel: "x", timeLabel: "y", depositMinor: 1200, totalMinor: 4000,
      currency: "EUR", guestName: "G", guestPhone: null },
  })),
}));
const { sendBookingEmail } = await import("@/lib/email/send");
const { settleCheckout } = await import("@/lib/payments/settle");
type Db = Parameters<typeof settleCheckout>[0];
const send = vi.mocked(sendBookingEmail);

const session = (over: object = {}) => ({
  id: "cs_1", payment_status: "paid", payment_intent: "pi_1", amount_total: 1200, currency: "eur",
  created: Math.floor(Date.now() / 1000), ...over,
}) as unknown as Stripe.Checkout.Session;

function db(opts: { payment?: object | null; account?: string; outcome?: string; booking?: string } = {}) {
  const payment = opts.payment === undefined ? { id: "p1", studio_id: "s1", booking_id: "b1", amount_minor: 1200, currency: "EUR" } : opts.payment;
  return fakeDb((c) => {
    if (c.table === "rpc:apply_payment_success") return { data: opts.outcome ?? "confirmed" };
    if (c.table === "payments" && first(c) === "select") return { data: payment };
    if (c.table === "payment_accounts") return { data: { stripe_account_id: opts.account ?? "acct_1" } };
    if (c.table === "bookings") return { data: { status: opts.booking ?? "confirmed" } };
    if (c.table === "studios") return { data: { id: "s1", slug: "s", name: "S", timezone: "Europe/Paris" } };
    return {};
  });
}
const rpcs = (calls: Call[]) => calls.filter((c) => c.table.startsWith("rpc:"));
const stamps = (calls: Call[]) => calls.filter((c) => c.table === "payments" && first(c) === "update");

const kinds = () => send.mock.calls.map(([a]) => a.kind);
beforeEach(() => { send.mockReset().mockResolvedValue("sent"); });

describe("settleCheckout", () => {
  it("does nothing for an unpaid session", async () => {
    const { client, calls } = db();
    expect(await settleCheckout(client as Db, session({ payment_status: "unpaid" }), "acct_1")).toBe("unpaid");
    expect(rpcs(calls)).toHaveLength(0);
  });
  it("ignores a session we didn't open, or one from another studio's account", async () => {
    const none = db({ payment: null });
    expect(await settleCheckout(none.client as Db, session(), "acct_1")).toBe("unknown");
    const other = db({ account: "acct_2" });
    expect(await settleCheckout(other.client as Db, session(), "acct_1")).toBe("unknown");
    expect(rpcs([...none.calls, ...other.calls])).toHaveLength(0);
  });
  it.each([{ amount_total: 1100 }, { currency: "usd" }])("refuses a different amount or currency: %o", async (over) => {
    const { client, calls } = db();
    await expect(settleCheckout(client as Db, session(over), "acct_1")).rejects.toThrow("amount_mismatch");
    expect(rpcs(calls)).toHaveLength(0);
  });
  it("records the payment, confirms by email and closes the checkout", async () => {
    const { client, calls } = db();
    expect(await settleCheckout(client as Db, session(), "acct_1")).toBe("confirmed");
    expect(arg(rpcs(calls)[0], "args")?.[0]).toEqual({ p_payment: "p1", p_provider_payment_id: "pi_1", p_method: "card", p_payer_phone: null });
    expect(kinds()).toEqual(["booking_confirmed", "booking_paid"]);
    expect(send.mock.calls[0][0]).toMatchObject({ kind: "booking_confirmed", to: "g@example.invalid", bookingId: "b1", studioId: "s1" });
    expect(arg(stamps(calls)[0], "update")?.[0]).toEqual({ checkout_closed_at: expect.any(String) });
  });
  it("a request studio sends « request received »", async () => {
    const { client } = db({ outcome: "pending_approval", booking: "pending_approval" });
    expect(await settleCheckout(client as Db, session(), "acct_1")).toBe("pending_approval");
    expect(kinds()).toEqual(["request_received", "request_paid"]);
    expect(send.mock.calls[1][0]).toMatchObject({ to: "studio@example.invalid", replyTo: "g@example.invalid" });
    expect(send.mock.calls[1][0].content.text).toContain("https://app.test/d/s/r/AB12");
  });
  it("a duplicate sends the email for the booking's current status (email_log drops a real duplicate)", async () => {
    const { client } = db({ outcome: "duplicate" });
    expect(await settleCheckout(client as Db, session(), "acct_1")).toBe("duplicate");
    expect(kinds()).toEqual(["booking_confirmed", "booking_paid"]);
  });
  it("a duplicate on a cancelled booking sends nothing", async () => {
    const { client } = db({ outcome: "duplicate", booking: "cancelled_by_client" });
    await settleCheckout(client as Db, session(), "acct_1");
    expect(send).not.toHaveBeenCalled();
  });
  it.each(["refund_late_payment", "refund_late_started"])("%s: the guest is told about the refund, checkout closed", async (outcome) => {
    const { client, calls } = db({ outcome, booking: "expired" });
    expect(await settleCheckout(client as Db, session(), "acct_1")).toBe(outcome);
    expect(kinds()).toEqual(["late_payment"]);
    expect(send.mock.calls[0][0].content.text).toContain("remboursé sur votre carte");
    expect(stamps(calls)).toHaveLength(1);
  });
  it("retries when only the studio's email failed", async () => {
    send.mockResolvedValueOnce("sent").mockResolvedValueOnce("failed");
    const { client, calls } = db();
    await settleCheckout(client as Db, session(), "acct_1");
    expect(stamps(calls)).toHaveLength(0);
  });
  it("keeps the checkout open when the email failed, so the tick retries, but not for ever", async () => {
    send.mockResolvedValue("failed");
    const fresh = db();
    await settleCheckout(fresh.client as Db, session(), "acct_1");
    expect(stamps(fresh.calls)).toHaveLength(0);
    const old = db({ outcome: "duplicate" });
    await settleCheckout(old.client as Db, session({ created: Math.floor(Date.now() / 1000) - 3 * 3600 }), "acct_1");
    expect(stamps(old.calls)).toHaveLength(1);
  });
  it("throws when the database refuses, so the webhook is retried", async () => {
    const { client } = fakeDb((c) => (c.table.startsWith("rpc:") ? { error: { message: "down" } }
      : c.table === "payment_accounts" ? { data: { stripe_account_id: "acct_1" } }
      : { data: { id: "p1", studio_id: "s1", booking_id: "b1", amount_minor: 1200, currency: "EUR" } }));
    await expect(settleCheckout(client as Db, session(), "acct_1")).rejects.toBeTruthy();
  });
});
