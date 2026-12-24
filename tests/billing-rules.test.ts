import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeDb, type Reply } from "./fake-db";
import { billingState, closesOn, dueStage, firstDue, type Billing } from "@/lib/billing-rules";
import { readBilling, readPayments } from "@/lib/billing";

const DUE = new Date("2026-12-20T00:00:00Z");
const H = 3_600_000, D = 24 * H;
const at = (ms: number) => new Date(DUE.getTime() + ms);
const b = (o: Partial<Billing> = {}): Billing => ({ priceMinor: 15000, due: DUE, card: false, autoSuspended: false, ...o });
const sent = (stage: number, atMs = 0, about: Date | null = DUE) => ({ stage, for: about, at: at(atMs) });
const nothing = { stage: 0, for: null, at: null };

describe("billingState and dueStage", () => {
  it.each([
    ["6 days before", -6 * D, b(), nothing, "ok", 0],
    ["5 days before", -5 * D, b(), nothing, "soon", 1],
    ["5 days before, already sent", -4 * D, b(), sent(1, -5 * D), "soon", 0],
    ["5 days before, card", -5 * D, b({ card: true }), nothing, "ok", 0],
    ["on the day", 0, b(), sent(1), "late", 2],
    ["23 h after, card", 23 * H, b({ card: true }), nothing, "ok", 0],
    ["24 h after, card", 24 * H, b({ card: true }), nothing, "late", 2],
    ["7 days after", 7 * D, b(), sent(2), "late", 3],
    ["13 days after, warned", 13 * D, b(), sent(3, 5 * D), "late", 0],
    ["14 days after, warned exactly 7 days ago", 14 * D, b(), sent(3, 7 * D), "late", 4],
    ["14 days after, warned 6 days ago", 14 * D, b(), sent(3, 8 * D), "late", 0],
    ["40 days after, never warned", 40 * D, b(), nothing, "late", 3],
    ["on the day, warned about an older date", 0, b(), sent(3, -30 * D, at(-30 * D)), "late", 2],
    ["free", 40 * D, b({ priceMinor: null }), sent(3, 7 * D), "free", 0],
    ["closed for non-payment", 40 * D, b({ autoSuspended: true }), sent(4, 14 * D), "closed", 0],
    ["closed, then paid, but it can't reopen", -20 * D, b({ autoSuspended: true }), sent(4, 14 * D), "blocked", 0],
    ["closed, 13 days late after a new date", 13 * D, b({ autoSuspended: true }), nothing, "blocked", 0],
    ["closed, then made free, but it can't reopen", 40 * D, b({ autoSuspended: true, priceMinor: null }), nothing, "blocked", 0],
  ] as const)("%s", (_, offset, billing, last, state, stage) => {
    expect(billingState(billing, at(offset))).toBe(state);
    expect(dueStage(billing, last, at(offset))).toBe(stage);
  });
  it("closes 14 days after the due date", () => expect(closesOn(DUE)).toEqual(at(14 * D)));
});

describe("firstDue", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  it("is 30 days after going live", () => expect(firstDue(new Date("2026-12-20T10:00:00Z"), now, "Africa/Abidjan")).toBe("2027-01-19"));
  it("is 30 days from today once those have passed", () => expect(firstDue(new Date("2026-10-01T10:00:00Z"), now, "Africa/Abidjan")).toBe("2027-01-23"));
  it("counts days in the studio's zone", () => expect(firstDue(new Date("2026-12-20T23:30:00Z"), now, "Europe/Paris")).toBe("2027-01-20"));
});

describe("readBilling", () => {
  const read = (r: Reply) => readBilling(fakeDb(() => r).client as never, "s1");
  const row = { price_minor: 2900, current_period_end: "2026-12-20T00:00:00+00:00", auto_suspended_at: null, stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1", stripe_livemode: false };
  afterEach(() => vi.unstubAllEnvs());
  it("no row is free", async () => expect(await read({ data: null })).toEqual({ priceMinor: null, due: null, card: false, autoSuspended: false, customer: null }));
  it("an error is never free", async () => { await expect(read({ error: { message: "down" } })).rejects.toThrow("down"); });
  it("a card counts only with the same kind of key", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    expect(await read({ data: row })).toMatchObject({ priceMinor: 2900, due: DUE, card: true, customer: "cus_1" });
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_x");
    expect(await read({ data: row })).toMatchObject({ card: false, customer: null });
  });
  it("lists payments, newest first", async () => {
    const db = fakeDb(() => ({ data: [{ amount_minor: 15000, currency: "XOF", method: "wave", reference: null, paid_until: row.current_period_end, created_at: row.current_period_end }] }));
    expect(await readPayments(db.client as never, "s1")).toEqual([{ amountMinor: 15000, currency: "XOF", method: "wave", reference: null, paidUntil: DUE, createdAt: DUE }]);
    expect(db.calls[0].ops).toContainEqual(["order", ["created_at", { ascending: false }]]);
  });
});
