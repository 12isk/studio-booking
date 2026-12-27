import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, first, type Call, type Reply } from "./fake-db";

let db: ReturnType<typeof fakeDb>;
const sessions = { create: vi.fn(), retrieve: vi.fn(), expire: vi.fn() };
const portal = { create: vi.fn() };
const subscriptions = { retrieve: vi.fn(), cancel: vi.fn() };
class Redirected extends Error { constructor(public url: string) { super("redirect"); } }
let ctx: { role: string; asAdmin: boolean; email: string; studio: { id: string; slug: string; name: string } };
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Redirected(url); } }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test" }));
vi.mock("@/lib/dashboard", () => ({ getStudioContext: async () => ctx }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => db.client }));
vi.mock("@/lib/studio-cache", () => ({ revalidateStudioHosts: vi.fn() }));
vi.mock("@/lib/email/deliver", () => ({ deliver: vi.fn() }));
vi.mock("@/lib/payments/stripe-client", async (original) => ({
  ...(await original<object>()),
  stripeClient: () => ({ checkout: { sessions }, billingPortal: { sessions: portal }, subscriptions, invoices: { list: async () => ({ data: [] }) } }),
}));
const { trialEnd } = await import("@/lib/billing-rules");
const { closeCheckout, openCheckout } = await import("@/lib/payments/stripe-billing");
const { manageCard, payByCard } = await import("@/app/d/[slug]/abonnement/actions");
const { GET } = await import("@/app/d/[slug]/abonnement/retour/route");
type Admin = Parameters<typeof openCheckout>[0];

const NOW = new Date("2027-01-10T12:00:00Z"), H = 3600_000;
const inHours = (h: number) => new Date(NOW.getTime() + h * H);
const S1 = "5b0d1e2a-0000-4000-8000-00000000c001";
const blank = {
  price_minor: 2900 as number | null, current_period_end: inHours(30 * 24).toISOString(), auto_suspended_at: null, stripe_customer_id: null as string | null,
  stripe_subscription_id: null as string | null, stripe_livemode: null as boolean | null, stripe_checkout_id: null as string | null,
};
let row: typeof blank, currency: string, claimed: object[];
const respond = (c: Call): Reply => {
  if (c.table === "studios") return { data: { currency, slug: "elan", name: "Élan" } };
  if (c.table === "rpc:billing_card_sync") {
    const p = arg(c, "args")![0] as { p_subscription: string | null; p_customer: string };
    row = { ...row, stripe_subscription_id: p.p_subscription, stripe_customer_id: p.p_customer, stripe_livemode: false };
    return { data: "open" };
  }
  if (first(c) === "update") return { data: claimed };
  return { data: row };
};
const open = () => openCheckout(db.client as unknown as Admin, { studioId: S1, slug: "elan", name: "Élan", email: "ada@example.invalid" });
const goes = async (p: Promise<unknown>) => p.then((r) => r, (e) => { if (e instanceof Redirected) return e.url; throw e; });
const live = { id: "sub_1", status: "active", customer: "cus_1", livemode: false, metadata: { studio_id: S1 } };

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
  vi.spyOn(console, "error").mockImplementation(() => {});
  row = { ...blank }; currency = "EUR"; claimed = [{ studio_id: S1 }];
  ctx = { role: "owner", asAdmin: false, email: "ada@example.invalid", studio: { id: S1, slug: "elan", name: "Élan" } };
  db = fakeDb(respond);
  sessions.create.mockReset().mockResolvedValue({ id: "cs_test_new", url: "https://checkout.stripe.test/new" });
  sessions.retrieve.mockReset(); sessions.expire.mockReset().mockResolvedValue({});
  portal.create.mockReset().mockResolvedValue({ url: "https://billing.stripe.test/p" });
  subscriptions.retrieve.mockReset().mockResolvedValue(live);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it.each([["30 days", 720, 720], ["49 h 1 min", 49 + 1 / 60, 49 + 1 / 60], ["10 h: never a lost day", 10, 49], ["past: charged at once", -1, null]])(
  "free days, due in %s", (_, due, end) => {
    expect(trialEnd(inHours(due), NOW)).toBe(end === null ? undefined : Math.floor(inHours(end).getTime() / 1000));
  });

describe("openCheckout", () => {
  it("a monthly card subscription at the studio's price, starting after the days already paid", async () => {
    expect(await open()).toBe("https://checkout.stripe.test/new");
    expect(sessions.create.mock.calls[0][0]).toMatchObject({
      mode: "subscription", allowed_payment_method_types: ["card"], adaptive_pricing: { enabled: false }, locale: "fr", customer_email: "ada@example.invalid",
      line_items: [{ quantity: 1, price_data: { currency: "eur", unit_amount: 2900, recurring: { interval: "month" } } }],
      subscription_data: { metadata: { studio_id: S1 }, trial_end: Date.parse(row.current_period_end) / 1000 },
      success_url: "https://app.test/d/elan/abonnement/retour?session_id={CHECKOUT_SESSION_ID}", cancel_url: "https://app.test/d/elan/abonnement",
    });
    const claim = db.calls.find((c) => first(c) === "update")!;
    expect(arg(claim, "update")).toEqual([{ stripe_checkout_id: "cs_test_new" }]);
    expect(claim.ops).toContainEqual(["is", ["stripe_checkout_id", null]]);
  });
  it("late: no free days", async () => {
    row.current_period_end = inHours(-24).toISOString();
    await open();
    expect(sessions.create.mock.calls[0][0].subscription_data).not.toHaveProperty("trial_end");
  });
  it("keeps the customer Stripe knows, unless made with the other key", async () => {
    row = { ...row, stripe_customer_id: "cus_1", stripe_livemode: false };
    await open();
    expect(sessions.create.mock.calls[0][0]).toMatchObject({ customer: "cus_1" });
    expect(sessions.create.mock.calls[0][0]).not.toHaveProperty("customer_email");
    row = { ...row, stripe_livemode: false }; vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_x");
    await open();
    expect(sessions.create.mock.calls[1][0]).toMatchObject({ customer_email: "ada@example.invalid" });
  });
  it("a test key opens nothing for a studio that paid for real", async () => {
    row = { ...row, stripe_customer_id: "cus_1", stripe_livemode: true };
    await expect(open()).rejects.toThrow("live_customer_exists");
    expect(sessions.create).not.toHaveBeenCalled();
  });
  it.each([["XOF", () => { currency = "XOF"; }], ["no price", () => { row.price_minor = null; }]])("refused: %s", async (_, change) => {
    change();
    await expect(open()).rejects.toThrow("not_for_card");
    expect(sessions.create).not.toHaveBeenCalled();
  });
  it("already paid by card: back to the page", async () => {
    row = { ...row, stripe_subscription_id: "sub_1", stripe_livemode: false };
    expect(await open()).toBe("https://app.test/d/elan/abonnement");
    expect(sessions.create).not.toHaveBeenCalled();
  });
  it("closes the checkout left open in another tab before making a new one", async () => {
    row.stripe_checkout_id = "cs_test_old";
    sessions.retrieve.mockResolvedValue({ id: "cs_test_old", status: "open" });
    sessions.create.mockImplementation(async () => { expect(sessions.expire).toHaveBeenCalledWith("cs_test_old"); return { id: "cs_test_new", url: "https://x.test" }; });
    await open();
    expect(db.calls.find((c) => first(c) === "update")!.ops).toContainEqual(["eq", ["stripe_checkout_id", "cs_test_old"]]);
  });
  it("one just paid makes no second subscription", async () => {
    row.stripe_checkout_id = "cs_test_old";
    sessions.retrieve.mockResolvedValue({ id: "cs_test_old", status: "complete", subscription: "sub_1" });
    expect(await open()).toBe("https://app.test/d/elan/abonnement");
    expect(sessions.create).not.toHaveBeenCalled();
  });
  it("after a cancellation the studio can subscribe again", async () => {
    row = { ...row, stripe_checkout_id: "cs_test_old", stripe_customer_id: "cus_1", stripe_livemode: false };
    sessions.retrieve.mockResolvedValue({ id: "cs_test_old", status: "complete", subscription: "sub_1" });
    subscriptions.retrieve.mockResolvedValue({ ...live, status: "canceled" });
    expect(await open()).toBe("https://checkout.stripe.test/new");
  });
  it("doesn't ask this key about a checkout made with the other one", async () => {
    row.stripe_checkout_id = "cs_live_old";
    await open();
    expect(sessions.retrieve).not.toHaveBeenCalled();
  });
  it("another tab was faster: ours is closed", async () => {
    claimed = [];
    await expect(open()).rejects.toThrow("checkout_raced");
    expect(sessions.expire).toHaveBeenCalledWith("cs_test_new");
  });
});

describe("closeCheckout, before the admin records something", () => {
  const close = () => closeCheckout(db.client as unknown as Admin, S1);
  const synced = () => db.calls.some((c) => c.table === "rpc:billing_card_sync");
  it("closes the page still open", async () => {
    row.stripe_checkout_id = "cs_test_old"; sessions.retrieve.mockResolvedValue({ status: "open" });
    await close();
    expect(sessions.expire).toHaveBeenCalledWith("cs_test_old");
    expect(synced()).toBe(false);
  });
  it.each([null, "cs_live_old"])("nothing to ask Stripe (%s)", async (id) => {
    row.stripe_checkout_id = id;
    await close();
    expect(sessions.retrieve).not.toHaveBeenCalled();
  });
  it("already paid there: copied first", async () => {
    row.stripe_checkout_id = "cs_test_old"; sessions.retrieve.mockResolvedValue({ status: "complete", subscription: "sub_1" });
    await close();
    expect(sessions.expire).not.toHaveBeenCalled();
    expect(synced()).toBe(true);
  });
  it("paid at the very moment we close it: copied too", async () => {
    row.stripe_checkout_id = "cs_test_old"; sessions.expire.mockRejectedValue(new Error("not open"));
    sessions.retrieve.mockResolvedValueOnce({ status: "open" }).mockResolvedValueOnce({ status: "complete", subscription: "sub_1" });
    await close();
    expect(synced()).toBe(true);
  });
  it("still open: says so", async () => {
    row.stripe_checkout_id = "cs_test_old"; sessions.expire.mockRejectedValue(new Error("down")); sessions.retrieve.mockResolvedValue({ status: "open" });
    await expect(close()).rejects.toThrow("down");
  });
});

describe("the buttons", () => {
  it("send the owner to Stripe", async () => {
    expect(await goes(payByCard("elan", {}))).toBe("https://checkout.stripe.test/new");
    row = { ...row, stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1", stripe_livemode: false };
    expect(await goes(manageCard("elan", {}))).toBe("https://billing.stripe.test/p");
    expect(portal.create).toHaveBeenCalledWith({ customer: "cus_1", locale: "fr", return_url: "https://app.test/d/elan/abonnement/retour" });
  });
  it.each([["staff", { role: "staff" }], ["support", { asAdmin: true }]])("%s can't use them", async (_, who) => {
    ctx = { ...ctx, ...who };
    expect(await payByCard("elan", {})).toEqual({ error: true });
    expect(await manageCard("elan", {})).toEqual({ error: true });
    expect(db.calls).toEqual([]);
  });
  it("no customer: no portal", async () => {
    expect(await manageCard("elan", {})).toEqual({ error: true });
    expect(portal.create).not.toHaveBeenCalled();
  });
});

describe("back from Stripe", () => {
  const back = async (query = "") => GET(new NextRequest(`https://app.test/d/elan/abonnement/retour${query}`), { params: Promise.resolve({ slug: "elan" }) });
  const synced = () => db.calls.some((c) => c.table === "rpc:billing_card_sync");
  it("copies the subscription without waiting for the webhook", async () => {
    row.stripe_checkout_id = "cs_test_1";
    sessions.retrieve.mockResolvedValue({ id: "cs_test_1", status: "complete", subscription: "sub_1" });
    const res = await back("?session_id=cs_test_1");
    expect(res.headers.get("location")).toBe("https://app.test/d/elan/abonnement");
    expect(synced()).toBe(true);
  });
  it("another studio's session changes nothing", async () => {
    row.stripe_checkout_id = "cs_test_1";
    await back("?session_id=cs_test_other");
    expect(sessions.retrieve).not.toHaveBeenCalled();
    expect(synced()).toBe(false);
  });
  it("from the portal: asks about the stored card", async () => {
    row = { ...row, stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1", stripe_livemode: false };
    await back();
    expect(synced()).toBe(true);
  });
  it("staff: nothing", async () => {
    ctx = { ...ctx, role: "staff" };
    await back("?session_id=cs_test_1");
    expect(db.calls).toEqual([]);
  });
  it("Stripe down: still back on the page", async () => {
    row.stripe_checkout_id = "cs_test_1";
    sessions.retrieve.mockRejectedValue(new Error("down"));
    expect((await back("?session_id=cs_test_1")).headers.get("location")).toBe("https://app.test/d/elan/abonnement");
  });
});
