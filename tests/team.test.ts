import { beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, first, type Call, type Reply } from "./fake-db";

let db: ReturnType<typeof fakeDb>;
let ctx: { userId: string; role: string; studio: { id: string; slug: string; name: string } };
let team: object[] = [];
let pending: object[] = [];
let write: Reply = { data: [{ user_id: "u2" }] };
const respond = (c: Call): Reply => {
  if (c.table === "rpc:studio_team") return { data: team };
  if (c.table === "invitations") return first(c) === "select" ? { data: pending } : first(c) === "insert" ? { data: { id: "i-new" } } : {};
  if (c.table === "studio_members") return write;
  return {};
};
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); } }));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test" }));
vi.mock("@/lib/supabase/server", () => ({ createSessionClient: async () => db.client }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => db.client }));
vi.mock("@/lib/dashboard", () => ({ getStudioContext: async () => ctx }));
vi.mock("@/lib/email/deliver", () => ({ deliver: vi.fn() }));
const { deliver } = await import("@/lib/email/deliver");
const { hashToken, inviteMember } = await import("@/lib/invitations");
const { cancelInvite, changeRole, invite, removeMember } = await import("@/app/d/[slug]/equipe/actions");
const send = vi.mocked(deliver);

const studio = { id: "s1", name: "Élan" };
const U1 = "11111111-1111-4111-8111-111111111111", U2 = "22222222-2222-4222-8222-222222222222";
const idle = { status: "idle" as const };
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const on = (table: string, op: string) => db.calls.filter((c) => c.table === table && first(c) === op);
const eqs = (c: Call) => Object.fromEntries(c.ops.filter(([op]) => op === "eq").map(([, a]) => a as [string, unknown]));
const ask = (email = "Awa@Example.invalid") => inviteMember(studio, email, "staff", U1);

beforeEach(() => {
  ctx = { userId: U1, role: "owner", studio: { id: "s1", slug: "elan", name: "Élan" } };
  team = [{ user_id: U1, email: "owner@example.invalid", role: "owner" }]; pending = []; write = { data: [{ user_id: U2 }] };
  db = fakeDb(respond);
  send.mockReset().mockResolvedValue("sent");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("inviteMember", () => {
  it("replaces the pending invitation, so the old link dies, and stores only the new hash", async () => {
    pending = [{ id: "i-old", email: "awa@example.invalid" }];
    expect(await ask()).toBe("sent");
    const order = db.calls.filter((c) => c.table === "invitations").map(first);
    expect(order).toEqual(["select", "delete", "insert"]);
    expect(eqs(on("invitations", "delete")[0])).toEqual({ id: "i-old" });
    const row = arg(on("invitations", "insert")[0], "insert")![0] as Record<string, string>;
    const token = send.mock.calls[0][0].content.text.match(/https:\/\/app\.test\/invitation\/([\w-]+)/)![1];
    expect(row).toMatchObject({ kind: "member", studio_id: "s1", email: "awa@example.invalid", role: "staff", created_by: U1, token_hash: hashToken(token) });
    expect(JSON.stringify(db.calls)).not.toContain(token);
  });
  it("lasts 7 days", async () => {
    await ask();
    const row = arg(on("invitations", "insert")[0], "insert")![0] as Record<string, string>;
    expect(Math.round((Date.parse(row.expires_at) - Date.now()) / 3600_000)).toBe(7 * 24);
  });
  it("sends nothing to someone already in the studio", async () => {
    team.push({ user_id: U2, email: "Awa@example.invalid", role: "staff" });
    expect(await ask()).toBe("already_member");
    expect(send).not.toHaveBeenCalled();
    expect(on("invitations", "insert")).toEqual([]);
  });
  it("stops at 10 pending, but still re-sends one of them", async () => {
    pending = Array.from({ length: 10 }, (_, i) => ({ id: `i${i}`, email: `p${i}@example.invalid` }));
    expect(await ask()).toBe("too_many");
    expect(send).not.toHaveBeenCalled();
    expect(await ask("p3@example.invalid")).toBe("sent");
  });
  it.each(["failed", "skipped"] as const)("leaves no invitation behind when the email is %s", async (result) => {
    send.mockResolvedValue(result);
    expect(await ask()).toBe("failed");
    expect(on("invitations", "delete").map(eqs)).toEqual([{ id: "i-new" }]);
  });
});

describe("team actions", () => {
  it("refuse staff, and write nothing", async () => {
    ctx.role = "staff";
    const refused = { status: "error", message: "ownerOnly" };
    expect(await invite("elan", idle, form({ email: "a@example.invalid", role: "owner" }))).toEqual(refused);
    expect(await cancelInvite("elan", idle, form({ id: U2 }))).toEqual(refused);
    expect(await changeRole("elan", idle, form({ user: U1, role: "owner" }))).toEqual(refused);
    expect(await removeMember("elan", idle, form({ user: U1 }))).toEqual(refused);
    expect(db.calls).toEqual([]);
  });
  it("refuse a bad email or role", async () => {
    expect(await invite("elan", idle, form({ email: "nope", role: "staff" }))).toEqual({ status: "error", message: "invalid" });
    expect(await invite("elan", idle, form({ email: "a@example.invalid", role: "admin" }))).toEqual({ status: "error", message: "invalid" });
  });
  it("cancel only a pending invitation of this studio", async () => {
    expect(await cancelInvite("elan", idle, form({ id: U2 }))).toMatchObject({ status: "done" });
    const c = on("invitations", "delete")[0];
    expect(eqs(c)).toEqual({ id: U2, studio_id: "s1", kind: "member" });
    expect(arg(c, "is")).toEqual(["accepted_at", null]);
  });
  it("change a role or remove someone in this studio only", async () => {
    expect(await changeRole("elan", idle, form({ user: U2, role: "owner" }))).toMatchObject({ status: "done" });
    expect(await removeMember("elan", idle, form({ user: U2 }))).toMatchObject({ status: "done" });
    for (const op of ["update", "delete"]) expect(eqs(on("studio_members", op)[0])).toEqual({ studio_id: "s1", user_id: U2 });
  });
  it("explain that one owner must stay", async () => {
    write = { error: { message: "last_owner" } };
    expect(await changeRole("elan", idle, form({ user: U1, role: "staff" }))).toEqual({ status: "error", message: "last_owner" });
    expect(await removeMember("elan", idle, form({ user: U1 }))).toEqual({ status: "error", message: "last_owner" });
  });
  it("don't claim success when nothing changed", async () => {
    write = { data: [] };
    expect(await removeMember("elan", idle, form({ user: U2 }))).toEqual({ status: "error", message: "failed" });
  });
  it("take you out of the page when you lose access to it", async () => {
    await expect(removeMember("elan", idle, form({ user: U1 }))).rejects.toThrow(/^REDIRECT \/d$/);
    await expect(changeRole("elan", idle, form({ user: U1, role: "staff" }))).rejects.toThrow("REDIRECT /d/elan");
  });
});
