import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, first, type Call, type Reply } from "./fake-db";

let db: ReturnType<typeof fakeDb>, server: ReturnType<typeof fakeDb>;
let allowed = true, saved: object | null, rpc: Reply;
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("@/lib/env", () => ({ env: { rootDomain: "studio.12isk.xyz" } }));
vi.mock("@/lib/admin", () => ({ requireAdmin: async () => { if (!allowed) throw new Error("NOT_FOUND"); return { supabase: db.client }; } }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => server.client }));
vi.mock("@/lib/studio-cache", () => ({ expireStudioHosts: vi.fn() }));
const { domainWorks, parseDomain } = await import("@/lib/domains");
const { GET } = await import("@/app/api/domain-check/route");
const { addDomain, checkDomain, removeDomain } = await import("@/app/admin/(panel)/studios/[slug]/domain-actions");

const HOST = "reserver.elan.ci";
const respond = (c: Call): Reply => (c.table === "studios" ? { data: { id: "s1" } } : c.table === "studio_domains" ? { data: saved } : rpc);
const form = (hostname: string) => { const f = new FormData(); f.set("hostname", hostname); return f; };
const rpcs = () => db.calls.filter((c) => c.table.startsWith("rpc:")).map((c) => [c.table.slice(4), arg(c, "args")![0]]);
const fetched = vi.fn();
beforeEach(() => {
  allowed = true; saved = { hostname: HOST }; rpc = {}; db = fakeDb(respond); server = fakeDb(() => ({}));
  fetched.mockReset().mockImplementation(async () => GET()); vi.stubGlobal("fetch", fetched);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("parseDomain", () => {
  it.each([[HOST, HOST], ["https://Reserver.Elan.ci/reserver?x=1", HOST], [" elan.ci. ", "elan.ci"]])("%s", (raw, host) => expect(parseDomain(raw, "studio.12isk.xyz")).toBe(host));
  it.each(["", "elan", "localhost", "127.0.0.1", "10.0.0.1", "[::1]", "db.internal", "a b.ci", "elan.ci:8080x", "user@elan.ci", "-a.ci", "studio.12isk.xyz", "x.studio.12isk.xyz", "app.vercel.app"])(
    "refuses %s", (raw) => expect(parseDomain(raw, "studio.12isk.xyz")).toBeNull());
});

describe("domainWorks", () => {
  it("only when our app answers there, without following redirects", async () => {
    expect(await domainWorks(HOST)).toBe(true);
    expect(fetched).toHaveBeenCalledWith(`https://${HOST}/api/domain-check`, expect.objectContaining({ redirect: "manual" }));
  });
  it.each([["another site", async () => new Response("hello")], ["a redirect", async () => new Response(null, { status: 308 })], ["no DNS", async () => { throw new Error("ENOTFOUND"); }]])(
    "not for %s", async (_, answer) => { fetched.mockImplementation(answer); expect(await domainWorks(HOST)).toBe(false); });
});

describe("the admin's buttons", () => {
  it("nobody else can use them", async () => {
    allowed = false;
    for (const act of [addDomain("elan", {}, form(HOST)), checkDomain("elan", HOST, {}), removeDomain("elan", HOST, {})]) await expect(act).rejects.toThrow("NOT_FOUND");
    expect([...db.calls, ...server.calls]).toEqual([]);
  });
  it("adds, cleaned up", async () => {
    expect(await addDomain("elan", {}, form(`https://${HOST}/`))).toEqual({ done: "added", hostname: HOST, at: expect.any(Number) });
    expect(rpcs()).toEqual([["admin_add_domain", { p_studio: "s1", p_hostname: HOST }]]);
  });
  it("says when it is taken or wrong, and keeps what was typed", async () => {
    rpc = { error: { message: "domain_taken" } };
    expect(await addDomain("elan", {}, form(HOST))).toMatchObject({ error: "domain_taken", typed: HOST });
    expect(await addDomain("elan", {}, form("elan"))).toMatchObject({ error: "invalid", typed: "elan" });
  });
  it("opens an address only once it answers", async () => {
    expect(await checkDomain("elan", HOST, {})).toMatchObject({ done: "works" });
    expect(server.calls.map(first)).toEqual(["update"]);
    server.calls.length = 0; fetched.mockRejectedValue(new Error("down"));
    expect(await checkDomain("elan", HOST, {})).toMatchObject({ error: "not_ready" });
    expect(server.calls).toEqual([]);
  });
  it("never calls an address that isn't this studio's", async () => {
    saved = null;
    expect(await checkDomain("elan", "other.ci", {})).toMatchObject({ error: "failed" });
    expect(fetched).not.toHaveBeenCalled();
  });
  it("removes", async () => {
    expect(await removeDomain("elan", HOST, {})).toMatchObject({ done: "removed" });
    expect(rpcs()).toEqual([["admin_remove_domain", { p_studio: "s1", p_hostname: HOST }]]);
  });
});
