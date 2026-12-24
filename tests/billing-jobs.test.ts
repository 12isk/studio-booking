import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, first, type Call, type Reply } from "./fake-db";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("use the fake db"); } }));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test" }));
vi.mock("@/lib/email/deliver", () => ({ deliver: vi.fn() }));
vi.mock("@/lib/studio-cache", () => ({ revalidateStudioHosts: vi.fn() }));
const { deliver } = await import("@/lib/email/deliver");
const { revalidateStudioHosts } = await import("@/lib/studio-cache");
const { runBilling } = await import("@/lib/billing-jobs");
type Admin = NonNullable<Parameters<typeof runBilling>[1]>;
const send = vi.mocked(deliver);

const NOW = new Date("2026-12-24T12:00:00Z");
const iso = (days: number) => new Date(Date.UTC(2026, 11, 24) + days * 86_400_000).toISOString().replace(".000Z", "+00:00");
const sub = (o: object = {}) => ({
  studio_id: "s1", price_minor: 15000, current_period_end: iso(-1), auto_suspended_at: null, stripe_customer_id: null,
  stripe_subscription_id: null, stripe_livemode: null, reminder_stage: 0, reminder_for: null, reminder_at: null, ...o,
});
const card = { stripe_customer_id: "cus_1", stripe_subscription_id: "sub_1", stripe_livemode: false };

let subs: ReturnType<typeof sub>[], closed: object[], claimed: object[], suspend: unknown, reopen: string;
let db: ReturnType<typeof fakeDb>;
const studio = { id: "s1", slug: "elan", name: "Élan", currency: "XOF", timezone: "Africa/Abidjan" };
const respond = (c: Call): Reply => {
  if (c.table === "studios") return { data: [studio, { ...studio, id: "s2", slug: "mix", name: "Mix" }] };
  if (c.table === "studio_members") return { data: [{ user_id: "ada" }, { user_id: "bob" }] };
  if (c.table === "rpc:billing_suspend") return { data: suspend };
  if (c.table === "rpc:billing_try_reopen") return { data: reopen };
  if (first(c) === "update") return { data: claimed };
  if (arg(c, "maybeSingle")) return { data: subs.find((s) => s.studio_id === arg(c, "eq")![1]) ?? null };
  return { data: arg(c, "not")?.[0] === "auto_suspended_at" ? closed : subs };
};
const getUserById = vi.fn(async (id: string) => ({ data: { user: { email: `${id}@example.invalid` } }, error: null }));
const run = (refresh?: Parameters<typeof runBilling>[2]) => runBilling(NOW, { ...db.client, auth: { admin: { getUserById } } } as unknown as Admin, refresh);
const updates = () => db.calls.filter((c) => first(c) === "update");
const rpcs = (name: string) => db.calls.filter((c) => c.table === `rpc:${name}`).map((c) => arg(c, "args")![0]);

beforeEach(() => {
  subs = [sub()]; closed = []; claimed = [{ studio_id: "s1" }]; suspend = true; reopen = "open";
  db = fakeDb(respond);
  send.mockReset().mockResolvedValue("sent");
  vi.mocked(revalidateStudioHosts).mockReset();
  vi.stubEnv("PLATFORM_EMAIL_ALERT", "help@example.invalid"); vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe("reminders", () => {
  it.each([
    ["5 days before", { current_period_end: iso(4) }, 1, "Votre abonnement se renouvelle le 28 décembre 2026", /15\s000\sF\sCFA à régler d'ici le 28 décembre 2026 pour Élan/],
    ["due", {}, 2, "Votre abonnement est à régler", /reste ouverte 14 jours/],
    ["card refused", { ...card, current_period_end: iso(-2) }, 2, "Votre carte n'a pas pu être débitée", /Mettez votre carte à jour/],
    ["warning", { current_period_end: iso(-7) }, 3, "La réservation en ligne va fermer", /fermera à partir du 31 décembre 2026 pour Élan/],
    ["a warning weeks late still leaves 7 days", { current_period_end: iso(-40) }, 3, "La réservation en ligne va fermer", /à partir du 31 décembre 2026/],
  ] as const)("%s", async (_, row, stage, subject, text) => {
    subs = [sub(row)];
    expect(await run(async () => {})).toEqual({ reminded: 1, closed: 0 });
    expect(send.mock.calls.map(([m]) => m.to)).toEqual(["ada@example.invalid", "bob@example.invalid"]);
    const mail = send.mock.calls[0][0];
    expect(mail.content.subject).toBe(subject);
    expect(mail.content.text).toMatch(text);
    expect(mail.content.text).toContain("https://app.test/d/elan/abonnement");
    expect(mail.replyTo).toBe("help@example.invalid");
    expect(arg(updates()[0], "update")).toEqual([{ reminder_stage: stage, reminder_for: subs[0].current_period_end, reminder_at: NOW.toISOString() }]);
  });
  it("reads only live studios with a price", async () => {
    await run();
    expect(db.calls[0].ops).toContainEqual(["not", ["price_minor", "is", null]]);
    expect(db.calls[0].ops).toContainEqual(["is", ["auto_suspended_at", null]]);
    expect(db.calls.find((c) => c.table === "studios")!.ops).toContainEqual(["eq", ["status", "live"]]);
  });
  it("claims before sending, on the date and the last reminder it read", async () => {
    subs = [sub({ reminder_stage: 1, reminder_for: iso(-1), reminder_at: iso(-6) })];
    send.mockImplementation(async () => { expect(updates()).toHaveLength(1); return "sent"; });
    await run();
    expect(updates()[0].ops).toContainEqual(["eq", ["current_period_end", iso(-1)]]);
    expect(updates()[0].ops).toContainEqual(["eq", ["reminder_at", iso(-6)]]);
  });
  it("sends nothing when another tick claimed it, or the studio just paid", async () => {
    claimed = [];
    expect(await run()).toEqual({ reminded: 0, closed: 0 });
    expect(send).not.toHaveBeenCalled();
  });
  it.each(["failed", "skipped"] as const)("every email %s: the reminder doesn't count, so nobody closes unwarned", async (result) => {
    send.mockResolvedValue(result);
    expect(await run()).toEqual({ reminded: 0, closed: 0 });
    expect(arg(updates()[1], "update")).toEqual([{ reminder_stage: 0, reminder_for: null, reminder_at: null }]);
  });
  it("one studio's failure doesn't stop the next", async () => {
    subs = [sub(), sub({ studio_id: "s2" })];
    getUserById.mockRejectedValueOnce(new Error("down"));
    expect(await run()).toMatchObject({ reminded: 1 });
  });
});

describe("closing", () => {
  beforeEach(() => { subs = [sub({ current_period_end: iso(-15), reminder_stage: 3, reminder_for: iso(-15), reminder_at: iso(-8) })]; });
  it("closes on the date it read, refreshes the site, and tells the owners", async () => {
    expect(await run()).toEqual({ reminded: 0, closed: 1 });
    expect(rpcs("billing_suspend")).toEqual([{ p_studio: "s1", p_due: iso(-15) }]);
    expect(revalidateStudioHosts).toHaveBeenCalledWith("s1", "elan", expect.anything());
    expect(send.mock.calls[0][0].content.subject).toBe("La réservation en ligne est fermée");
    expect(send.mock.calls[0][0].content.text).not.toMatch(/\bde Élan/); // "de" + a name starting with a vowel
  });
  it("says nothing when the database refuses", async () => {
    suspend = false;
    expect(await run()).toEqual({ reminded: 0, closed: 0 });
    expect(send).not.toHaveBeenCalled();
    expect(revalidateStudioHosts).not.toHaveBeenCalled();
  });
});

describe("a card", () => {
  beforeEach(() => { subs = [sub({ ...card, current_period_end: iso(-15), reminder_stage: 3, reminder_for: iso(-15), reminder_at: iso(-8) })]; });
  it("asks Stripe first: a missed webhook never closes a studio that paid", async () => {
    expect(await run(async () => { subs = [sub({ ...card, current_period_end: iso(16) })]; })).toEqual({ reminded: 0, closed: 0 });
    expect(rpcs("billing_suspend")).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });
  it("Stripe can't answer: nothing happens, and the next studio still runs", async () => {
    subs = [subs[0], sub({ studio_id: "s2" })];
    expect(await run(async () => { throw new Error("stripe down"); })).toEqual({ reminded: 1, closed: 0 });
    expect(rpcs("billing_suspend")).toEqual([]);
  });
  it("no way to ask Stripe: left alone", async () => {
    expect(await run()).toEqual({ reminded: 0, closed: 0 });
    expect(rpcs("billing_suspend")).toEqual([]);
  });
});

describe("reopening", () => {
  beforeEach(() => { subs = []; closed = [{ studio_id: "s1" }]; });
  it("tries again for studios closed for non-payment, and refreshes the site", async () => {
    reopen = "reopened";
    await run();
    expect(rpcs("billing_try_reopen")).toEqual([{ p_studio: "s1" }]);
    expect(revalidateStudioHosts).toHaveBeenCalledWith("s1", "elan", expect.anything());
  });
  it("by card: asks Stripe first, so a lost webhook doesn't keep a paying studio closed", async () => {
    closed = [sub({ ...card, auto_suspended_at: iso(-3) })]; reopen = "open";
    const refresh = vi.fn(async () => { expect(rpcs("billing_try_reopen")).toEqual([]); });
    await run(refresh);
    expect(refresh).toHaveBeenCalledWith(expect.anything(), "s1");
  });
  it("Stripe can't answer for one: the next is still tried", async () => {
    closed = [sub({ ...card, auto_suspended_at: iso(-3) }), sub({ studio_id: "s2", auto_suspended_at: iso(-3) })];
    await run(async () => { throw new Error("down"); });
    expect(rpcs("billing_try_reopen")).toContainEqual({ p_studio: "s2" });
  });
  it("still closed: nothing to refresh", async () => {
    reopen = "still_closed";
    await run();
    expect(revalidateStudioHosts).not.toHaveBeenCalled();
  });
});
