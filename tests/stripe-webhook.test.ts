import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { arg, fakeDb, first, type Call, type Reply } from "./fake-db";

let db: ReturnType<typeof fakeDb>;
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => db.client }));
vi.mock("@/lib/payments/settle", () => ({ settleCheckout: vi.fn() }));
vi.mock("@/lib/payments/stripe-account", () => ({ refreshStripeAccount: vi.fn() }));
vi.mock("@/lib/payments/stripe-jobs", () => ({ applyRefundUpdate: vi.fn() }));
const { applyRefundUpdate } = await import("@/lib/payments/stripe-jobs");
const { settleCheckout } = await import("@/lib/payments/settle");
const { refreshStripeAccount } = await import("@/lib/payments/stripe-account");
const { POST } = await import("@/app/api/webhooks/stripe/route");

const SECRET = "whsec_test";
const stripe = new Stripe("sk_test_x");
const evt = (over: object = {}) => ({
  id: "evt_1", object: "event", type: "checkout.session.completed", account: "acct_1", livemode: false,
  data: { object: { id: "cs_1", object: "checkout.session", customer_email: "guest@example.invalid" } }, ...over,
});
const post = (body: object, secret = SECRET) => {
  const payload = JSON.stringify(body);
  return POST(new Request("http://localhost/api/webhooks/stripe", {
    method: "POST", body: payload,
    headers: { "stripe-signature": stripe.webhooks.generateTestHeaderString({ payload, secret }) },
  }));
};
const DUP: Reply = { error: { code: "23505" } };
/** `seen`: null = new event, otherwise the stored row's processed_at. */
const useDb = (seen: { processed_at: string | null } | null = null) => {
  db = fakeDb((c) => (first(c) === "insert" ? (seen ? DUP : {}) : first(c) === "select" ? { data: seen } : {}));
};
const updates = (calls: Call[]) => calls.filter((c) => first(c) === "update").map((c) => arg(c, "update")?.[0]);

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
  vi.mocked(settleCheckout).mockReset().mockResolvedValue("confirmed");
  vi.mocked(refreshStripeAccount).mockReset().mockResolvedValue();
  vi.mocked(applyRefundUpdate).mockReset().mockResolvedValue();
  vi.spyOn(console, "error").mockImplementation(() => {});
  useDb();
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("POST /api/webhooks/stripe", () => {
  it("answers 503 without a secret", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    expect((await post(evt())).status).toBe(503);
  });
  it("refuses a bad signature and writes nothing", async () => {
    expect((await post(evt(), "whsec_other")).status).toBe(400);
    expect(db.calls).toHaveLength(0);
  });
  it("logs a new event without guest details, processes it, stamps it", async () => {
    expect((await post(evt())).status).toBe(200);
    expect(arg(db.calls[0], "insert")?.[0]).toEqual({
      provider: "stripe", event_id: "evt_1",
      payload: { id: "evt_1", type: "checkout.session.completed", account: "acct_1", object_id: "cs_1" },
    });
    expect(settleCheckout).toHaveBeenCalledWith(db.client, expect.objectContaining({ id: "cs_1" }), "acct_1");
    expect(updates(db.calls)).toEqual([{ processed_at: expect.any(String), error: null }]);
  });
  it("skips an event already processed", async () => {
    useDb({ processed_at: "2027-01-01T00:00:00Z" });
    expect((await post(evt())).status).toBe(200);
    expect(settleCheckout).not.toHaveBeenCalled();
  });
  it("runs again an event whose first try failed", async () => {
    useDb({ processed_at: null });
    expect((await post(evt())).status).toBe(200);
    expect(settleCheckout).toHaveBeenCalledTimes(1);
  });
  it("stores the error and answers 500 when processing fails, so Stripe retries", async () => {
    vi.mocked(settleCheckout).mockRejectedValue(new Error("amount_mismatch"));
    expect((await post(evt())).status).toBe(500);
    expect(updates(db.calls)).toEqual([{ error: "amount_mismatch" }]);
  });
  it("ignores an event of the other mode", async () => {
    expect((await post(evt({ livemode: true }))).status).toBe(200);
    expect(db.calls).toHaveLength(0);
  });
  it.each(["account.updated", "account.application.deauthorized"])("refreshes the account on %s", async (type) => {
    await post(evt({ type, data: { object: { id: "x_1", object: "account" } } }));
    expect(refreshStripeAccount).toHaveBeenCalledWith("acct_1", db.client);
  });
  it.each(["refund.updated", "refund.failed"])("%s updates the refund", async (type) => {
    await post(evt({ type, data: { object: { id: "re_1", object: "refund" } } }));
    expect(applyRefundUpdate).toHaveBeenCalledWith(db.client, expect.objectContaining({ id: "re_1" }), "acct_1");
  });
  it("ignores event types we don't handle", async () => {
    expect((await post(evt({ type: "payout.paid" }))).status).toBe(200);
    expect(db.calls).toHaveLength(0);
  });
});
