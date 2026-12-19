import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { arg, fakeDb, first, type Call } from "./fake-db";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("use the fake db"); } }));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test", env: {} }));
vi.mock("@/lib/studio-cache", () => ({ revalidateStudioHosts: vi.fn() }));

const { revalidateStudioHosts } = await import("@/lib/studio-cache");
const { accountState, connectState, refreshStripeAccount, runAccountChecks, startStripeConnect } = await import("@/lib/payments/stripe-account");
type Db = Parameters<typeof startStripeConnect>[2];

const studio = { id: "s1", slug: "sandbox-paris", name: "Studio Test Paris", country: "FR", currency: "EUR", contactEmail: null as string | null };
const account = (status: string, deadlines: string[] = []) => ({
  id: "acct_1",
  configuration: { merchant: { capabilities: { card_payments: { status } } } },
  requirements: { entries: deadlines.map((d) => ({ minimum_deadline: { status: d } })) },
}) as unknown as Stripe.V2.Core.Account;

function fakeStripe(current = account("active")) {
  const accounts = { create: vi.fn(async () => ({ id: "acct_new" })), retrieve: vi.fn(async () => current) };
  const accountLinks = { create: vi.fn(async () => ({ url: "https://connect.stripe.com/x" })) };
  return { accounts, accountLinks, client: { v2: { core: { accounts, accountLinks } } } as unknown as Stripe };
}
const dbWith = (row: object | null) => fakeDb((c) => (c.table === "studios" ? { data: { slug: "sandbox-paris" } } : first(c) === "select" ? { data: row } : {}));
const writes = (calls: Call[]) => calls.filter((c) => c.table === "payment_accounts" && first(c) !== "select");

beforeEach(() => { vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x"); vi.mocked(revalidateStudioHosts).mockClear(); });
afterEach(() => vi.unstubAllEnvs());

describe("accountState", () => {
  it("enables charges only when card payments are active", () => {
    expect(accountState(account("active")).chargesEnabled).toBe(true);
    expect(accountState(account("pending")).chargesEnabled).toBe(false);
    expect(accountState(account("restricted")).chargesEnabled).toBe(false);
    expect(accountState({ id: "acct_1" } as Stripe.V2.Core.Account).chargesEnabled).toBe(false);
  });
  it("details are submitted when nothing is due now", () => {
    expect(accountState(account("pending", ["eventually_due"])).detailsSubmitted).toBe(true);
    expect(accountState(account("pending", ["currently_due"])).detailsSubmitted).toBe(false);
    expect(accountState(account("restricted", ["eventually_due", "past_due"])).detailsSubmitted).toBe(false);
  });
});

describe("connectState", () => {
  const row = { stripe_livemode: false, charges_enabled: false };
  it("is hidden without a key, outside France and outside EUR", () => {
    expect(connectState(studio, null, null)).toBe("hidden");
    expect(connectState({ country: "CI", currency: "XOF" }, null, "test")).toBe("hidden");
  });
  it("goes from connect to unfinished to active", () => {
    expect(connectState(studio, null, "test")).toBe("connect");
    expect(connectState(studio, row, "test")).toBe("unfinished");
    expect(connectState(studio, { ...row, charges_enabled: true }, "test")).toBe("active");
  });
  it("a test account with a live key starts over", () => {
    expect(connectState(studio, { ...row, charges_enabled: true }, "live")).toBe("connect");
  });
  it("a live account is out of reach of a test key", () => {
    expect(connectState(studio, { stripe_livemode: true, charges_enabled: true }, "test")).toBe("hidden");
  });
});

describe("startStripeConnect", () => {
  it("creates the account, saves it, and returns the onboarding link", async () => {
    const s = fakeStripe();
    const { client, calls } = dbWith(null);
    expect(await startStripeConnect(studio, "owner@example.invalid", client as Db, s.client)).toBe("https://connect.stripe.com/x");
    const [params, options] = s.accounts.create.mock.calls[0] as unknown as [Stripe.V2.Core.AccountCreateParams, object];
    expect(params).toEqual({
      contact_email: "owner@example.invalid", display_name: "Studio Test Paris", dashboard: "full",
      identity: { country: "fr" },
      defaults: { currency: "eur", responsibilities: { fees_collector: "stripe", losses_collector: "stripe" } },
      configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
    });
    expect(options).toEqual({ idempotencyKey: "account:s1:test" });
    expect(arg(writes(calls)[0], "upsert")).toEqual([
      { studio_id: "s1", provider: "stripe", stripe_account_id: "acct_new", stripe_livemode: false,
        charges_enabled: false, details_submitted: false, last_checked_at: null },
      { onConflict: "studio_id,provider" },
    ]);
    expect(s.accountLinks.create).toHaveBeenCalledWith({
      account: "acct_new",
      use_case: { type: "account_onboarding", account_onboarding: {
        return_url: "https://app.test/d/sandbox-paris/paiement/stripe?etape=retour",
        refresh_url: "https://app.test/d/sandbox-paris/paiement/stripe?etape=reprendre",
      } },
    });
  });
  it("prefers the studio's contact email", async () => {
    const s = fakeStripe();
    await startStripeConnect({ ...studio, contactEmail: "studio@example.invalid" }, "owner@example.invalid", dbWith(null).client as Db, s.client);
    expect((s.accounts.create.mock.calls[0] as unknown as [{ contact_email: string }])[0].contact_email).toBe("studio@example.invalid");
  });
  it("a second click on an unfinished account makes a new link, no new account", async () => {
    const s = fakeStripe();
    const { client, calls } = dbWith({ stripe_account_id: "acct_1", stripe_livemode: false });
    await startStripeConnect(studio, "o@example.invalid", client as Db, s.client);
    expect(s.accounts.create).not.toHaveBeenCalled();
    expect(writes(calls)).toHaveLength(0);
    expect(s.accountLinks.create).toHaveBeenCalledWith(expect.objectContaining({ account: "acct_1" }));
  });
  it("a live key replaces a stored test account", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_x");
    const s = fakeStripe();
    const { client, calls } = dbWith({ stripe_account_id: "acct_1", stripe_livemode: false });
    await startStripeConnect(studio, "o@example.invalid", client as Db, s.client);
    expect(arg(writes(calls)[0], "upsert")?.[0]).toMatchObject({ stripe_account_id: "acct_new", stripe_livemode: true, charges_enabled: false });
  });
  it("a test key never replaces a live account", async () => {
    const s = fakeStripe();
    const { client, calls } = dbWith({ stripe_account_id: "acct_1", stripe_livemode: true });
    await expect(startStripeConnect(studio, "o@example.invalid", client as Db, s.client)).rejects.toThrow("live_account_exists");
    expect(s.accounts.create).not.toHaveBeenCalled();
    expect(writes(calls)).toHaveLength(0);
  });
  it("refuses a studio outside France", async () => {
    const s = fakeStripe();
    await expect(startStripeConnect({ ...studio, country: "CI", currency: "XOF" }, "o@example.invalid", dbWith(null).client as Db, s.client))
      .rejects.toThrow("country_not_supported");
    expect(s.accounts.create).not.toHaveBeenCalled();
  });
});

describe("refreshStripeAccount", () => {
  const row = { studio_id: "s1", stripe_livemode: false };
  it("re-reads the account, updates the row and refreshes the public pages", async () => {
    const s = fakeStripe(account("active"));
    const { client, calls } = dbWith(row);
    await refreshStripeAccount("acct_1", client as Db, s.client);
    expect(s.accounts.retrieve).toHaveBeenCalledWith("acct_1", { include: ["configuration.merchant", "requirements"] });
    expect(arg(writes(calls)[0], "update")?.[0]).toMatchObject({ charges_enabled: true, details_submitted: true, last_checked_at: expect.any(String) });
    expect(arg(writes(calls)[0], "eq")).toEqual(["stripe_account_id", "acct_1"]);
    expect(revalidateStudioHosts).toHaveBeenCalledWith("s1", "sandbox-paris", client);
  });
  it("turns charges off when Stripe restricts the account", async () => {
    const { client, calls } = dbWith(row);
    await refreshStripeAccount("acct_1", client as Db, fakeStripe(account("restricted", ["past_due"])).client);
    expect(arg(writes(calls)[0], "update")?.[0]).toMatchObject({ charges_enabled: false, details_submitted: false });
  });
  it("doesn't refresh the public pages when nothing changed", async () => {
    await refreshStripeAccount("acct_1", dbWith({ ...row, charges_enabled: true }).client as Db, fakeStripe().client);
    expect(revalidateStudioHosts).not.toHaveBeenCalled();
  });
  it("turns charges off when the studio disconnected us", async () => {
    const s = fakeStripe();
    s.accounts.retrieve.mockRejectedValue(Object.assign(new Error("no access"), { type: "StripePermissionError", statusCode: 403 }));
    const { client, calls } = dbWith({ ...row, charges_enabled: true });
    await refreshStripeAccount("acct_1", client as Db, s.client);
    expect(arg(writes(calls)[0], "update")?.[0]).toMatchObject({ charges_enabled: false, last_checked_at: expect.any(String) });
    expect(revalidateStudioHosts).toHaveBeenCalled();
  });
  it("changes nothing when Stripe is just down", async () => {
    const s = fakeStripe();
    s.accounts.retrieve.mockRejectedValue(Object.assign(new Error("oops"), { type: "StripeAPIError", statusCode: 500 }));
    const { client, calls } = dbWith({ ...row, charges_enabled: true });
    await expect(refreshStripeAccount("acct_1", client as Db, s.client)).rejects.toThrow("oops");
    expect(writes(calls)).toHaveLength(0);
  });
  it("ignores an account we don't know, or one made with the other kind of key", async () => {
    const s = fakeStripe();
    await refreshStripeAccount("acct_x", dbWith(null).client as Db, s.client);
    await refreshStripeAccount("acct_1", dbWith({ ...row, stripe_livemode: true }).client as Db, s.client);
    expect(s.accounts.retrieve).not.toHaveBeenCalled();
  });
  it("throws when the row can't be saved, so the webhook is retried", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client } = fakeDb((c) => (first(c) === "select" ? { data: row } : { error: { message: "down" } }));
    await expect(refreshStripeAccount("acct_1", client as Db, fakeStripe().client)).rejects.toBeTruthy();
  });
});

describe("runAccountChecks", () => {
  const now = new Date("2027-01-16T09:00:00Z");
  it("re-reads stale accounts of the key's mode, and one failure doesn't stop the next", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const s = fakeStripe();
    s.accounts.retrieve.mockRejectedValueOnce(new Error("down"));
    const { client, calls } = fakeDb((c) => c.table === "studios" ? { data: { slug: "x" } }
      : c.ops.some(([n]) => n === "maybeSingle") ? { data: { studio_id: "s1", stripe_livemode: false, charges_enabled: false } }
      : first(c) === "select" ? { data: [{ stripe_account_id: "acct_1" }, { stripe_account_id: "acct_2" }] } : {});
    expect(await runAccountChecks(now, client as Db, s.client)).toBe(1);
    expect(calls[0].ops).toContainEqual(["eq", ["stripe_livemode", false]]);
    // unfinished: every 15 min; active: once a day
    expect(arg(calls[0], "or")?.[0]).toBe("last_checked_at.is.null,last_checked_at.lt.2027-01-15T09:00:00.000Z,and(charges_enabled.is.false,last_checked_at.lt.2027-01-16T08:45:00.000Z)");
  });
  it("does nothing without a key", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    const { client, calls } = fakeDb(() => ({}));
    expect(await runAccountChecks(now, client as Db)).toBe(0);
    expect(calls).toHaveLength(0);
  });
});
