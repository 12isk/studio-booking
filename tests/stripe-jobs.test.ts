import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { arg, fakeDb, first, type Call } from "./fake-db";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("use the fake db"); } }));
vi.mock("@/lib/payments/settle", () => ({ settleCheckout: vi.fn() }));
const { settleCheckout } = await import("@/lib/payments/settle");
const { applyRefundUpdate, refundStatus, runCheckouts, runRefunds } = await import("@/lib/payments/stripe-jobs");
type Db = Parameters<typeof runCheckouts>[1];

const now = new Date("2027-01-16T09:00:00Z");
const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
const ACCOUNTS = [{ studio_id: "s1", stripe_account_id: "acct_1" }];
const updates = (calls: Call[], table: string) =>
  calls.filter((c) => c.table === table && first(c) === "update").map((c) => arg(c, "update")?.[0] as Record<string, unknown>);
const eqs = (c: Call) => c.ops.filter(([n]) => n === "eq").map(([, a]) => a);

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
  vi.mocked(settleCheckout).mockReset().mockResolvedValue("confirmed");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("runCheckouts", () => {
  const setup = (session: object, hold: { status: string; hold_expires_at: string | null }, created = ago(12)) => {
    const db = fakeDb((c) => {
      if (c.table === "payment_accounts") return { data: ACCOUNTS };
      if (c.table === "payments" && first(c) === "select") return { data: [{ id: "p1", studio_id: "s1", booking_id: "b1", provider_ref: "cs_1", created_at: created }] };
      if (c.table === "bookings") return { data: [{ id: "b1", ...hold }] };
      return {};
    });
    const sessions = { retrieve: vi.fn(async () => ({ id: "cs_1", ...session })), expire: vi.fn(async () => ({})) };
    return { ...db, sessions, stripe: { checkout: { sessions } } as unknown as Stripe };
  };
  const over = { status: "expired", hold_expires_at: ago(2) };
  const running = { status: "hold", hold_expires_at: ago(-5) };

  it("settles a paid session the webhook never told us about", async () => {
    const s = setup({ status: "complete", payment_status: "paid" }, running);
    expect(await runCheckouts(now, s.client as Db, s.stripe)).toBe(1);
    expect(s.sessions.retrieve).toHaveBeenCalledWith("cs_1", {}, { stripeAccount: "acct_1" });
    expect(settleCheckout).toHaveBeenCalledWith(s.client, expect.objectContaining({ id: "cs_1" }), "acct_1");
    expect(s.sessions.expire).not.toHaveBeenCalled();
  });
  it("leaves an open session alone while the hold runs", async () => {
    const s = setup({ status: "open", payment_status: "unpaid" }, running);
    expect(await runCheckouts(now, s.client as Db, s.stripe)).toBe(0);
    expect(s.sessions.expire).not.toHaveBeenCalled();
    expect(updates(s.calls, "payments")).toHaveLength(0);
  });
  it("closes an open session once the hold is over, even before the booking row says so", async () => {
    for (const hold of [over, { status: "hold", hold_expires_at: ago(1) }]) {
      const s = setup({ status: "open", payment_status: "unpaid" }, hold);
      expect(await runCheckouts(now, s.client as Db, s.stripe)).toBe(1);
      expect(s.sessions.expire).toHaveBeenCalledWith("cs_1", {}, { stripeAccount: "acct_1" });
      expect(updates(s.calls, "payments")).toEqual([{ checkout_closed_at: now.toISOString() }]);
    }
  });
  it("doesn't stamp when Stripe refuses to close it because the guest just paid", async () => {
    const s = setup({ status: "open", payment_status: "unpaid" }, over);
    s.sessions.expire.mockRejectedValue(new Error("session is complete"));
    expect(await runCheckouts(now, s.client as Db, s.stripe)).toBe(0);
    expect(updates(s.calls, "payments")).toHaveLength(0);
  });
  it("stamps a session that expired by itself", async () => {
    const s = setup({ status: "expired", payment_status: "unpaid" }, over);
    expect(await runCheckouts(now, s.client as Db, s.stripe)).toBe(1);
    expect(s.sessions.expire).not.toHaveBeenCalled();
    expect(updates(s.calls, "payments")).toHaveLength(1);
  });
  it("gives up after 3 days on a checkout Stripe won't answer for, so it can't block the queue", async () => {
    const fresh = setup({}, over);
    fresh.sessions.retrieve.mockRejectedValue(new Error("account disconnected"));
    await runCheckouts(now, fresh.client as Db, fresh.stripe);
    expect(updates(fresh.calls, "payments")).toHaveLength(0);
    const old = setup({}, over, ago(4 * 24 * 60));
    old.sessions.retrieve.mockRejectedValue(new Error("account disconnected"));
    await runCheckouts(now, old.client as Db, old.stripe);
    expect(updates(old.calls, "payments")).toHaveLength(1);
  });
  it("reads accounts of the key's mode only, and does nothing without a key or an account", async () => {
    const s = setup({ status: "open" }, over);
    await runCheckouts(now, s.client as Db, s.stripe);
    expect(eqs(s.calls[0])).toContainEqual(["stripe_livemode", false]);
    const none = fakeDb(() => ({ data: [] }));
    expect(await runCheckouts(now, none.client as Db, s.stripe)).toBe(0);
    expect(none.calls).toHaveLength(1);
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    const off = fakeDb(() => ({}));
    expect(await runCheckouts(now, off.client as Db)).toBe(0);
    expect(off.calls).toHaveLength(0);
  });
});

describe("refundStatus", () => {
  it("maps Stripe's statuses", () => {
    expect(refundStatus("succeeded")).toBe("succeeded");
    expect(refundStatus("pending")).toBe("processing");
    expect(refundStatus("requires_action")).toBe("processing");
    for (const s of ["failed", "canceled", null]) expect(refundStatus(s)).toBe("failed");
  });
});

describe("runRefunds", () => {
  const setup = (row: object, opts: { provider?: string; created?: object; listed?: object[] } = {}) => {
    const refund = { id: "r1", studio_id: "s1", payment_id: "p1", amount_minor: 600, status: "pending", attempts: 0, provider_refund_id: null, created_at: ago(24 * 60), ...row };
    const db = fakeDb((c) => {
      if (c.table === "payment_accounts") return { data: ACCOUNTS };
      if (c.table === "refunds" && first(c) === "select") {
        const wanted = eqs(c).find(([k]) => k === "status")?.[1];
        return { data: wanted === refund.status ? [refund] : [] };
      }
      if (c.table === "payments") return { data: opts.provider === "manual" ? [] : [{ id: "p1", provider_payment_id: "pi_1" }] };
      return {};
    });
    const refunds = {
      create: vi.fn(async () => ({ id: "re_1", status: "succeeded", metadata: { refund_id: "r1" }, ...opts.created })),
      list: vi.fn(async () => ({ data: opts.listed ?? [] })),
      retrieve: vi.fn(async () => ({ id: "re_1", status: "succeeded", metadata: { refund_id: "r1" } })),
    };
    return { ...db, refunds, stripe: { refunds } as unknown as Stripe };
  };

  it("sends a new refund to the card, once", async () => {
    const s = setup({});
    expect(await runRefunds(now, s.client as Db, s.stripe)).toBe(1);
    expect(s.refunds.create).toHaveBeenCalledWith(
      { payment_intent: "pi_1", amount: 600, metadata: { refund_id: "r1" } },
      { stripeAccount: "acct_1", idempotencyKey: "refund:r1" },
    );
    expect(s.refunds.list).not.toHaveBeenCalled();
    expect(updates(s.calls, "refunds")).toEqual([{ status: "succeeded", provider_refund_id: "re_1", handled_at: now.toISOString(), last_error: null }]);
  });
  it("after a failed try, adopts the refund Stripe already made", async () => {
    const s = setup({ attempts: 1 }, { listed: [{ id: "re_x", status: "succeeded", metadata: { refund_id: "other" } }, { id: "re_9", status: "succeeded", metadata: { refund_id: "r1" } }] });
    await runRefunds(now, s.client as Db, s.stripe);
    expect(s.refunds.create).not.toHaveBeenCalled();
    expect(updates(s.calls, "refunds")[0]).toMatchObject({ status: "succeeded", provider_refund_id: "re_9" });
  });
  it("a retry uses a new key, because Stripe replays a stored error for the old one", async () => {
    const s = setup({ attempts: 2 }, { listed: [] });
    await runRefunds(now, s.client as Db, s.stripe);
    expect(s.refunds.create).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ idempotencyKey: "refund:r1:2" }));
  });
  it("spreads the tries over 12 hours, so a short outage doesn't end in a manual task", async () => {
    const sent = async (attempts: number, minutes: number) => {
      const s = setup({ attempts, created_at: ago(minutes) });
      await runRefunds(now, s.client as Db, s.stripe);
      return s.refunds.create.mock.calls.length;
    };
    expect(await sent(0, 0)).toBe(1);
    expect([await sent(1, 4), await sent(1, 5)]).toEqual([0, 1]);
    expect([await sent(2, 29), await sent(2, 30)]).toEqual([0, 1]);
    expect([await sent(3, 179), await sent(3, 180)]).toEqual([0, 1]);
    expect([await sent(4, 719), await sent(4, 720)]).toEqual([0, 1]);
  });
  it("a refund waiting for the studio's balance is processing, not handled", async () => {
    const s = setup({}, { created: { status: "pending" } });
    await runRefunds(now, s.client as Db, s.stripe);
    expect(updates(s.calls, "refunds")).toEqual([{ status: "processing", provider_refund_id: "re_1", handled_at: null, last_error: null }]);
  });
  it("counts errors and hands over to staff at the 5th", async () => {
    const s = setup({});
    s.refunds.create.mockRejectedValue(new Error("network"));
    expect(await runRefunds(now, s.client as Db, s.stripe)).toBe(0);
    expect(updates(s.calls, "refunds")).toEqual([{ attempts: 1, last_error: "network" }]);
    const last = setup({ attempts: 4 });
    last.refunds.create.mockRejectedValue(new Error("network"));
    await runRefunds(now, last.client as Db, last.stripe);
    expect(updates(last.calls, "refunds")).toEqual([{ attempts: 5, last_error: "network", status: "failed" }]);
  });
  it("asks again about a refund still processing after 24 h", async () => {
    const s = setup({ status: "processing", provider_refund_id: "re_1" });
    await runRefunds(now, s.client as Db, s.stripe);
    const query = s.calls.find((c) => c.table === "refunds" && eqs(c).some(([, v]) => v === "processing"))!;
    expect(arg(query, "lt")).toEqual(["created_at", ago(24 * 60)]);
    expect(s.refunds.retrieve).toHaveBeenCalledWith("re_1", {}, { stripeAccount: "acct_1" });
    expect(s.refunds.create).not.toHaveBeenCalled();
    expect(updates(s.calls, "refunds")[0]).toMatchObject({ status: "succeeded" });
  });
  it("never touches manual payments or accounts of the other mode", async () => {
    const s = setup({}, { provider: "manual" });
    expect(await runRefunds(now, s.client as Db, s.stripe)).toBe(0);
    expect(eqs(s.calls.find((c) => c.table === "payments")!)).toContainEqual(["provider", "stripe"]);
    expect(eqs(s.calls[0])).toContainEqual(["stripe_livemode", false]);
    expect(s.refunds.create).not.toHaveBeenCalled();
    expect(updates(s.calls, "refunds")).toHaveLength(0);
  });
});

describe("applyRefundUpdate", () => {
  const ID = "5b0d1e2a-0000-4000-8000-0000000000f1";
  const refund = (status: string, metadata: object = { refund_id: ID }) => ({ id: "re_1", status, metadata, failure_reason: "lost_or_stolen_card" }) as unknown as Stripe.Refund;
  const setup = (status: string, acct = "acct_1", provider_refund_id: string | null = "re_1") => fakeDb((c) => {
    if (c.table === "refunds" && first(c) === "select") return { data: { id: ID, studio_id: "s1", status, provider_refund_id } };
    if (c.table === "payment_accounts") return { data: { stripe_account_id: acct } };
    return {};
  });
  const after = async (from: string, to: string, ...rest: [string?, (string | null)?]) => {
    const db = setup(from, ...rest);
    await applyRefundUpdate(db.client as NonNullable<Db>, refund(to), "acct_1");
    return updates(db.calls, "refunds").map((u) => u.status);
  };
  it("follows the refund to its end", async () => {
    expect(await after("processing", "succeeded")).toEqual(["succeeded"]);
    expect(await after("pending", "pending")).toEqual(["processing"]);
    expect(await after("succeeded", "failed")).toEqual(["failed"]); // the bank sent it back
  });
  it("an old event never undoes a newer status", async () => {
    expect(await after("succeeded", "pending")).toEqual([]);
    expect(await after("failed", "pending")).toEqual([]);
    expect(await after("failed", "succeeded")).toEqual([]);
  });
  it("heals a refund we gave up on that Stripe did make", async () => {
    expect(await after("failed", "succeeded", "acct_1", null)).toEqual(["succeeded"]);
  });
  it("never reopens what staff settled by hand", async () => {
    for (const to of ["succeeded", "failed", "pending"]) expect(await after("manual_done", to)).toEqual([]);
  });
  it("ignores refunds made in the Stripe dashboard and other studios' accounts", async () => {
    const db = setup("pending");
    await applyRefundUpdate(db.client as NonNullable<Db>, refund("succeeded", {}), "acct_1");
    await applyRefundUpdate(db.client as NonNullable<Db>, refund("succeeded", { refund_id: "not-a-uuid" }), "acct_1");
    expect(db.calls).toHaveLength(0);
    expect(await after("pending", "succeeded", "acct_other")).toEqual([]);
  });
});
