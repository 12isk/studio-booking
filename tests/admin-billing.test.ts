import { beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, type Call, type Reply } from "./fake-db";

let db: ReturnType<typeof fakeDb>;
let allowed = true, currency = "XOF";
let rpc: Reply = {};
const respond = (c: Call): Reply => (c.table === "studios" ? { data: { id: "s1", currency } } : rpc);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("@/lib/admin", () => ({
  requireAdmin: async () => { if (!allowed) throw new Error("NOT_FOUND"); return { supabase: db.client, userId: "u1" }; },
}));
vi.mock("@/lib/studio-cache", () => ({ expireStudioHosts: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/payments/stripe-billing", () => ({ closeCheckout: vi.fn(async () => {}) }));
const { closeCheckout } = await import("@/lib/payments/stripe-billing");
const { revalidatePath } = await import("next/cache");
const { expireStudioHosts } = await import("@/lib/studio-cache");
const { markPaid, setPrice } = await import("@/app/admin/(panel)/studios/[slug]/billing-actions");

const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const rpcs = () => db.calls.filter((c) => c.table.startsWith("rpc:")).map((c) => [c.table.slice(4), arg(c, "args")![0]]);
const DUE = "2026-12-20T00:00:00+00:00";
const paid = (o: object = {}) => form({ due: DUE, months: "1", method: "wave", reference: "", ...o });

beforeEach(() => {
  allowed = true; currency = "XOF"; rpc = { data: "open" }; db = fakeDb(respond);
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("nothing happens for someone who isn't an admin", async () => {
  allowed = false;
  await expect(setPrice("elan", {}, form({ price: "15000", due: "2027-01-19" }))).rejects.toThrow("NOT_FOUND");
  await expect(markPaid("elan", {}, paid())).rejects.toThrow("NOT_FOUND");
  expect(db.calls).toEqual([]);
});

describe("a payment page the owner has open", () => {
  it.each([["price", () => setPrice("elan", {}, form({ price: "15000", due: "2027-01-19" }))], ["payment", () => markPaid("elan", {}, paid())]])(
    "is closed before the %s is written; if Stripe can't, nothing is", async (_, act) => {
      vi.mocked(closeCheckout).mockImplementationOnce(async () => { expect(rpcs()).toEqual([]); });
      expect(await act()).toHaveProperty("done");
      expect(closeCheckout).toHaveBeenCalledWith({}, "s1");
      db.calls.length = 0;
      vi.mocked(closeCheckout).mockRejectedValueOnce(new Error("down"));
      expect(await act()).toMatchObject({ error: "failed" });
      expect(rpcs()).toEqual([]);
    });
});

describe("setting the price", () => {
  it.each([["EUR", "29,50", 2950], ["EUR", "29.5", 2950], ["EUR", "29", 2900], ["XOF", "15 000", 15000], ["XOF", "15 000", 15000]])(
    "%s %s", async (c, price, minor) => {
      currency = c;
      expect(await setPrice("elan", {}, form({ price, due: "2027-01-19" }))).toMatchObject({ done: "saved" });
      expect(rpcs()).toEqual([["admin_set_subscription", { p_studio: "s1", p_price_minor: minor, p_due: "2027-01-19" }]]);
    });
  it("blank is free", async () => {
    await setPrice("elan", {}, form({ price: " ", due: "2027-01-19" }));
    expect(rpcs()).toEqual([["admin_set_subscription", { p_studio: "s1", p_price_minor: null, p_due: null }]]);
  });
  it.each([["XOF", "15000,5"], ["XOF", "-1"], ["XOF", "0"], ["XOF", "99"], ["EUR", "0,99"], ["EUR", "29,505"], ["EUR", "10001"], ["EUR", "abc"]])(
    "refuses %s %s and keeps what was typed", async (c, price) => {
      currency = c;
      expect(await setPrice("elan", {}, form({ price, due: "2027-01-19" }))).toMatchObject({ error: "invalid", typed: { price, due: "2027-01-19" } });
      expect(rpcs()).toEqual([]);
    });
  it("needs a date with a price", async () => expect(await setPrice("elan", {}, form({ price: "15000", due: "" }))).toMatchObject({ error: "invalid" }));
  it.each(["date_past", "pays_by_card", "not_opened_yet"])("explains %s", async (message) => {
    rpc = { error: { message } };
    expect(await setPrice("elan", {}, form({ price: "15000", due: "2027-01-19" }))).toMatchObject({ error: message });
  });
});

describe("recording a payment", () => {
  it("sends the date the admin saw, unchanged", async () => {
    expect(await markPaid("elan", {}, paid({ months: "3", reference: " T1 " }))).toMatchObject({ done: "paid" });
    expect(rpcs()).toEqual([["admin_mark_paid", { p_studio: "s1", p_due: DUE, p_months: 3, p_method: "wave", p_reference: "T1" }]]);
    expect(expireStudioHosts).not.toHaveBeenCalled();
  });
  it("shows the site again at once when the payment reopens it", async () => {
    rpc = { data: "reopened" };
    expect(await markPaid("elan", {}, paid())).toMatchObject({ done: "reopened" });
    expect(expireStudioHosts).toHaveBeenCalledWith("s1", "elan");
  });
  it("says when the studio can't reopen", async () => {
    rpc = { data: "still_closed" };
    expect(await markPaid("elan", {}, paid())).toMatchObject({ done: "still_closed" });
  });
  it("a second click changes nothing, and the page gets the new date", async () => {
    rpc = { error: { message: "already_recorded" } };
    expect(await markPaid("elan", {}, paid())).toMatchObject({ error: "already_recorded" });
    expect(revalidatePath).toHaveBeenCalled();
  });
  it.each([{ months: "0" }, { months: "13" }, { months: "1.5" }, { method: "card" }, { method: "x" }, { due: "" }])("refuses %j", async (o) => {
    expect(await markPaid("elan", {}, paid(o))).toMatchObject({ error: "invalid" });
    expect(rpcs()).toEqual([]);
  });
  it("hides an unknown error", async () => {
    rpc = { error: { message: "boom" } };
    expect(await markPaid("elan", {}, paid())).toMatchObject({ error: "failed" });
  });
});
