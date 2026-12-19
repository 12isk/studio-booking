import { beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, first, type Call, type Reply } from "./fake-db";

let db: ReturnType<typeof fakeDb>;
let ctx: { role: string; studio: { id: string; slug: string; status: string } };
const ready = { rooms: 1, offerings: 1, hours: 7 };
let counts = ready;
let accounts: object[] = [];
let mode: "test" | "live" | null = "test";
let onUpdate: Reply = { data: { id: "s1" } };
const respond = (c: Call): Reply => {
  if (first(c) === "update") return onUpdate;
  if (c.table === "payment_accounts") return { data: accounts };
  if (c.table === "studio_domains") return { data: [{ hostname: "studio-x.com" }] };
  return { data: [], count: { rooms: counts.rooms, offerings: counts.offerings, opening_hours: counts.hours }[c.table] ?? 0 };
};
const expired: string[] = [];
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: (t: string) => { expired.push(t); } }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); } }));
vi.mock("@/lib/env", () => ({ env: { rootDomain: "example.app" } }));
vi.mock("@/lib/tenant", () => ({ hostTag: (h: string) => `host:${h}` }));
vi.mock("@/lib/supabase/server", () => ({ createSessionClient: async () => db.client }));
vi.mock("@/lib/dashboard", () => ({ getStudioContext: async () => ctx }));
vi.mock("@/lib/payments/stripe-client", () => ({ stripeMode: () => mode, stripeClient: vi.fn() }));
const { goLive } = await import("@/app/onboarding/[slug]/go-live");

const stripe = (stripe_livemode: boolean) => ({ provider: "stripe", charges_enabled: true, cinetpay_site_id: null, stripe_livemode });
const updates = () => db.calls.filter((c) => first(c) === "update");
const go = () => goLive("studio-x");

beforeEach(() => {
  ctx = { role: "owner", studio: { id: "s1", slug: "studio-x", status: "draft" } };
  counts = ready; accounts = [stripe(false)]; mode = "test"; onUpdate = { data: { id: "s1" } }; expired.length = 0;
  db = fakeDb(respond);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("goLive", () => {
  it("changes only the status, and drops the cached 404 on every address", async () => {
    await expect(go()).rejects.toThrow("REDIRECT /onboarding/studio-x/en-ligne");
    expect(updates().map((c) => arg(c, "update"))).toEqual([[{ status: "live" }]]);
    expect(expired).toEqual(["host:studio-x.example.app", "host:studio-x.com"]);
  });
  it("says what is missing, and writes nothing", async () => {
    counts = { rooms: 1, offerings: 0, hours: 0 }; accounts = [];
    expect(await go()).toEqual({ error: "missing", missing: ["tarifs", "horaires", "paiements"] });
    expect(updates()).toEqual([]);
  });
  it("doesn't count a Stripe account made with the other kind of key", async () => {
    mode = "live";
    expect(await go()).toEqual({ error: "missing", missing: ["paiements"] });
  });
  it("is the owner's call, and never lifts a suspension", async () => {
    ctx.role = "staff";
    expect(await go()).toEqual({ error: "ownerOnly" });
    ctx = { role: "owner", studio: { ...ctx.studio, status: "suspended" } };
    expect(await go()).toEqual({ error: "suspended" });
    expect(updates()).toEqual([]);
  });
  it("pressed twice, shows the live page again", async () => {
    ctx.studio.status = "live";
    await expect(go()).rejects.toThrow("REDIRECT /onboarding/studio-x/en-ligne");
    expect(updates()).toEqual([]);
  });
  it("turns the database's refusals into messages", async () => {
    onUpdate = { error: { message: "payments_not_connected" } };
    expect(await go()).toEqual({ error: "missing", missing: ["paiements"] });
    onUpdate = { error: { message: "setup_incomplete" } };
    expect(await go()).toEqual({ error: "setup_incomplete" });
    onUpdate = { error: { message: "boom" } };
    expect(await go()).toEqual({ error: "failed" });
    expect(expired).toEqual([]);
  });
});
