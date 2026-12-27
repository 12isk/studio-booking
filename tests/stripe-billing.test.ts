import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { arg, fakeDb, first, type Call, type Reply } from "./fake-db";

let db: ReturnType<typeof fakeDb>;
const api = {
  subscriptions: { retrieve: vi.fn(), cancel: vi.fn() },
  invoices: { list: vi.fn() },
};
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => db.client }));
vi.mock("@/lib/payments/stripe-client", async (original) => ({
  ...(await original<object>()), stripeClient: () => ({ ...api, webhooks: new Stripe("sk_test_x").webhooks }),
}));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test" }));
vi.mock("@/lib/email/deliver", () => ({ deliver: vi.fn(async () => "sent") }));
vi.mock("@/lib/payments/settle", () => ({ settleCheckout: vi.fn() }));
vi.mock("@/lib/payments/stripe-account", () => ({ refreshStripeAccount: vi.fn() }));
vi.mock("@/lib/payments/stripe-jobs", () => ({ applyRefundUpdate: vi.fn() }));
vi.mock("@/lib/studio-cache", () => ({ revalidateStudioHosts: vi.fn() }));
const { deliver } = await import("@/lib/email/deliver");
const { revalidateStudioHosts } = await import("@/lib/studio-cache");
const { refreshCard, syncSubscription } = await import("@/lib/payments/stripe-billing");
const { POST } = await import("@/app/api/webhooks/stripe-billing/route");
type Admin = Parameters<typeof syncSubscription>[0];

const S1 = "5b0d1e2a-0000-4000-8000-00000000c001";
const at = (iso: string) => Date.parse(iso) / 1000;
const OLD = "2027-01-19T00:00:00.000Z", NEXT = "2027-02-19T00:00:00.000Z";
const invoice = (id: string, end: string, paid = 2900) => ({
  id, amount_paid: paid, currency: "eur", created: at("2026-12-20T10:00:00Z"),
  status_transitions: { paid_at: at("2026-12-20T10:05:00Z") }, lines: { data: [{ period: { start: 0, end: at(end) } }] },
});
const sub = (o: object = {}) => ({
  id: "sub_1", status: "active", customer: "cus_1", livemode: false, metadata: { studio_id: S1 },
  items: { data: [{ current_period_end: at(NEXT) }] }, ...o,
});
let stored: { stripe_subscription_id: string | null; stripe_livemode: boolean | null; current_period_end?: string } | null;
let answer: string;
let event: Reply;
const respond = (c: Call): Reply => {
  if (c.table === "subscriptions") return { data: stored };
  if (c.table === "rpc:billing_card_sync") return { data: answer };
  if (c.table === "studios") return { data: { slug: "elan", name: "Élan" } };
  if (c.table === "webhook_events" && first(c) === "insert") return event;
  return {};
};
const writes = () => db.calls.filter((c) => c.table === "rpc:billing_card_sync").map((c) => arg(c, "args")![0]);
const sync = () => syncSubscription(db.client as unknown as Admin, "sub_1");

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x"); vi.stubEnv("STRIPE_BILLING_WEBHOOK_SECRET", "whsec_b"); vi.stubEnv("PLATFORM_EMAIL_ALERT", "me@example.invalid");
  stored = { stripe_subscription_id: "sub_1", stripe_livemode: false }; answer = "open"; event = {};
  db = fakeDb(respond);
  api.subscriptions.retrieve.mockReset().mockResolvedValue(sub());
  api.subscriptions.cancel.mockReset().mockResolvedValue({});
  api.invoices.list.mockReset().mockResolvedValue({ data: [invoice("in_1", OLD)] });
  vi.mocked(deliver).mockClear(); vi.mocked(revalidateStudioHosts).mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const payment = (id: string, end: string) => ({ invoice: id, amount_minor: 2900, currency: "eur", paid_until: end, paid_at: "2026-12-20T10:05:00.000Z" });

describe("paid up to", () => {
  it("a refused renewal keeps the old date, although Stripe's period has already moved", async () => {
    api.subscriptions.retrieve.mockResolvedValue(sub({ status: "past_due" }));
    await sync();
    expect(api.invoices.list).toHaveBeenCalledWith({ subscription: "sub_1", status: "paid", limit: 24 });
    expect(writes()).toEqual([{
      p_studio: S1, p_customer: "cus_1", p_subscription: "sub_1", p_livemode: false, p_paid_until: OLD, p_payments: [payment("in_1", OLD)],
    }]);
  });
  it("a paid renewal moves it", async () => {
    api.invoices.list.mockResolvedValue({ data: [invoice("in_1", OLD), invoice("in_2", NEXT)] });
    await sync();
    expect(writes()[0]).toMatchObject({ p_paid_until: NEXT, p_payments: [payment("in_1", OLD), payment("in_2", NEXT)] });
  });
  it("free days: their end, and no payment", async () => {
    api.subscriptions.retrieve.mockResolvedValue(sub({ status: "trialing" }));
    api.invoices.list.mockResolvedValue({ data: [invoice("in_0", OLD, 0)] });
    await sync();
    expect(writes()[0]).toMatchObject({ p_paid_until: OLD, p_payments: [] });
  });
  it("nothing paid yet: no date", async () => {
    api.invoices.list.mockResolvedValue({ data: [] });
    await sync();
    expect(writes()[0]).toMatchObject({ p_paid_until: null, p_payments: [] });
  });
});

describe("which subscription", () => {
  it("not ours (no studio): ignored", async () => {
    api.subscriptions.retrieve.mockResolvedValue(sub({ metadata: {} }));
    await sync();
    expect(db.calls).toEqual([]);
  });
  it("a studio that is gone: no write, and no endless retries", async () => {
    stored = null;
    await sync();
    expect(writes()).toEqual([]);
  });
  it("not paid for yet: nothing", async () => {
    api.subscriptions.retrieve.mockResolvedValue(sub({ status: "incomplete" }));
    await sync();
    expect(writes()).toEqual([]);
  });
  it("cancelled: the card is taken off, the paid days stay", async () => {
    api.subscriptions.retrieve.mockResolvedValue(sub({ status: "canceled" }));
    await sync();
    expect(writes()[0]).toMatchObject({ p_subscription: null, p_paid_until: OLD });
  });
  it("an old one cancelled later changes nothing", async () => {
    stored = { stripe_subscription_id: "sub_2", stripe_livemode: false };
    api.subscriptions.retrieve.mockResolvedValue(sub({ status: "canceled" }));
    await sync();
    expect(writes()).toEqual([]);
  });
  it("a second live one is cancelled, and I am told", async () => {
    stored = { stripe_subscription_id: "sub_2", stripe_livemode: false };
    api.subscriptions.retrieve.mockImplementation(async (id: string) => sub({ id }));
    await sync();
    expect(api.subscriptions.cancel).toHaveBeenCalledWith("sub_1");
    expect(writes()).toEqual([]);
    const mail = vi.mocked(deliver).mock.calls[0][0];
    expect(mail.to).toBe("me@example.invalid");
    for (const part of ["Élan", "sub_1", "sub_2"]) expect(mail.content.text).toContain(part);
  });
  it.each(["failed", "skipped"] as const)("nobody told (%s): it is not cancelled, and Stripe will ask again", async (result) => {
    stored = { stripe_subscription_id: "sub_2", stripe_livemode: false };
    api.subscriptions.retrieve.mockImplementation(async (id: string) => sub({ id }));
    vi.mocked(deliver).mockResolvedValueOnce(result);
    await expect(sync()).rejects.toThrow("second_subscription_alert_not_sent");
    expect(api.subscriptions.cancel).not.toHaveBeenCalled();
  });
  it.each([
    ["the stored one is over", async (id: string) => sub({ id, status: id === "sub_2" ? "canceled" : "active" }), false],
    ["it is live and the stored one was a test", async (id: string) => sub({ id, livemode: true }), false],
  ])("takes its place when %s", async (_, retrieve, live) => {
    stored = { stripe_subscription_id: "sub_2", stripe_livemode: live };
    api.subscriptions.retrieve.mockImplementation(retrieve);
    await sync();
    expect(api.subscriptions.cancel).not.toHaveBeenCalled();
    expect(writes()[0]).toMatchObject({ p_subscription: "sub_1" });
  });
  it.each(["sub_2", null])("a test subscription never touches a studio that paid for real (stored: %s)", async (id) => {
    stored = { stripe_subscription_id: id, stripe_livemode: true };
    await sync();
    expect(writes()).toEqual([]);
    expect(api.subscriptions.cancel).not.toHaveBeenCalled();
  });
  it("paid but can't reopen: I am told once, when the paid date moves", async () => {
    answer = "still_closed"; stored = { ...stored!, current_period_end: "2026-12-19T00:00:00+00:00" };
    await sync();
    const mail = vi.mocked(deliver).mock.calls[0][0];
    expect(mail.to).toBe("me@example.invalid");
    expect(mail.content.text).toContain("Élan");
    expect(mail.content.text).toContain("https://app.test/admin/studios/elan");
    vi.mocked(deliver).mockClear();
    stored = { ...stored, current_period_end: "2027-01-19T00:00:00+00:00" };
    await sync();
    expect(deliver).not.toHaveBeenCalled();
  });
  it("reopened by the payment: the public pages refresh", async () => {
    answer = "reopened";
    await sync();
    expect(revalidateStudioHosts).toHaveBeenCalledWith(S1, "elan", db.client);
  });
});

it("refreshCard syncs the stored subscription, or nothing", async () => {
  await refreshCard(db.client as unknown as Admin, S1);
  expect(api.subscriptions.retrieve).toHaveBeenCalledWith("sub_1");
  stored = { stripe_subscription_id: null, stripe_livemode: null };
  api.subscriptions.retrieve.mockClear();
  await refreshCard(db.client as unknown as Admin, S1);
  expect(api.subscriptions.retrieve).not.toHaveBeenCalled();
});

describe("POST /api/webhooks/stripe-billing", () => {
  const post = (o: object, secret = "whsec_b") => {
    const payload = JSON.stringify({ id: "evt_1", object: "event", type: "invoice.paid", livemode: false, data: { object: { id: "x" } }, ...o });
    return POST(new Request("http://localhost/x", {
      method: "POST", body: payload, headers: { "stripe-signature": new Stripe("sk_test_x").webhooks.generateTestHeaderString({ payload, secret }) },
    }));
  };
  it.each([
    ["checkout.session.completed", { id: "cs_1", mode: "subscription", subscription: "sub_1" }],
    ["customer.subscription.updated", { id: "sub_1" }],
    ["customer.subscription.deleted", { id: "sub_1" }],
    ["invoice.paid", { id: "in_1", parent: { subscription_details: { subscription: "sub_1" } } }],
  ])("%s syncs the subscription", async (type, object) => {
    expect((await post({ type, data: { object } })).status).toBe(200);
    expect(writes()).toHaveLength(1);
  });
  it.each([
    ["an event of a studio's own account", { account: "acct_1", type: "customer.subscription.updated" }],
    ["the other mode", { livemode: true }],
    ["a type we don't use", { type: "payout.paid" }],
  ])("ignores %s", async (_, o) => {
    expect(await (await post(o)).json()).toEqual({ ignored: true });
    expect(db.calls).toEqual([]);
  });
  it.each([["checkout.session.completed", { id: "cs_1", mode: "payment", subscription: null }], ["invoice.paid", { id: "in_1", parent: null }]])(
    "%s without a subscription: nothing to do", async (type, object) => {
      expect((await post({ type, data: { object } })).status).toBe(200);
      expect(api.subscriptions.retrieve).not.toHaveBeenCalled();
    });
  it("refuses a bad signature", async () => { expect((await post({}, "whsec_other")).status).toBe(400); });
  it("Stripe down: 500, and the event stays to be done again", async () => {
    api.subscriptions.retrieve.mockRejectedValue(new Error("down"));
    expect((await post({ type: "customer.subscription.updated", data: { object: { id: "sub_1" } } })).status).toBe(500);
    const marks = db.calls.filter((c) => c.table === "webhook_events" && first(c) === "update").map((c) => arg(c, "update")![0]);
    expect(marks).toEqual([{ error: "down" }]);
  });
});

it("the studios' webhook ignores the platform's own events", async () => {
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_s");
  const { POST: studios } = await import("@/app/api/webhooks/stripe/route");
  const payload = JSON.stringify({ id: "evt_1", object: "event", type: "checkout.session.completed", livemode: false, data: { object: { id: "cs_1" } } });
  const res = await studios(new Request("http://localhost/x", {
    method: "POST", body: payload, headers: { "stripe-signature": new Stripe("sk_test_x").webhooks.generateTestHeaderString({ payload, secret: "whsec_s" }) },
  }));
  expect(await res.json()).toEqual({ ignored: true });
});
