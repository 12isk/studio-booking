import { beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, type Call, type Reply } from "./fake-db";

let db: ReturnType<typeof fakeDb>;
let allowed = true;
let rpc: Reply = {};
const respond = (c: Call): Reply => (c.table === "studios" ? { data: { id: "s1" } } : rpc);
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); } }));
vi.mock("@/lib/admin", () => ({
  requireAdmin: async () => { if (!allowed) throw new Error("NOT_FOUND"); return { supabase: db.client, userId: "u1" }; },
}));
vi.mock("@/lib/studio-cache", () => ({ expireStudioHosts: vi.fn() }));
const { expireStudioHosts } = await import("@/lib/studio-cache");
const { reopenStudio, suspendStudio } = await import("@/app/admin/(panel)/studios/[slug]/actions");
const { cancelCode, createCode } = await import("@/app/admin/(panel)/codes/actions");

const C = "11111111-1111-4111-8111-111111111111";
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const rpcs = () => db.calls.filter((c) => c.table.startsWith("rpc:")).map((c) => [c.table.slice(4), arg(c, "args")![0]]);

beforeEach(() => {
  allowed = true; rpc = {}; db = fakeDb(respond);
  vi.mocked(expireStudioHosts).mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("nothing happens for someone who isn't an admin", async () => {
  allowed = false;
  await expect(suspendStudio("elan", {}, form({ reason: "impayé" }))).rejects.toThrow("NOT_FOUND");
  await expect(reopenStudio("elan", {})).rejects.toThrow("NOT_FOUND");
  await expect(createCode({}, form({ note: "x" }))).rejects.toThrow("NOT_FOUND");
  await expect(cancelCode({}, form({ id: C }))).rejects.toThrow("NOT_FOUND");
  expect(db.calls).toEqual([]);
});

describe("suspending and reopening", () => {
  it("suspends with the reason, and the public page changes at once", async () => {
    expect(await suspendStudio("elan", {}, form({ reason: "  impayé " }))).toMatchObject({ done: "suspended" });
    expect(rpcs()).toEqual([["admin_suspend_studio", { p_studio: "s1", p_reason: "impayé" }]]);
    expect(expireStudioHosts).toHaveBeenCalledWith("s1", "elan");
  });
  it.each(["", "ab", "x".repeat(301)])("refuses a reason that is empty, too short or too long", async (reason) => {
    expect(await suspendStudio("elan", {}, form({ reason }))).toEqual({ error: "invalid" });
    expect(db.calls).toEqual([]);
  });
  it("reopens, and the public page changes at once", async () => {
    expect(await reopenStudio("elan", {})).toMatchObject({ done: "reopened" });
    expect(rpcs()).toEqual([["admin_reopen_studio", { p_studio: "s1" }]]);
    expect(expireStudioHosts).toHaveBeenCalledWith("s1", "elan");
  });
  it.each([["payments_not_connected", "payments_not_connected"], ["setup_incomplete", "setup_incomplete"], ["boom", "failed"]])(
    "explains %s and leaves the page alone", async (message, error) => {
      rpc = { error: { message } };
      expect(await reopenStudio("elan", {})).toEqual({ error });
      expect(expireStudioHosts).not.toHaveBeenCalled();
    });
});

describe("codes", () => {
  it("creates one with its note and returns it", async () => {
    rpc = { data: "ABCD2345" };
    expect(await createCode({}, form({ note: " Élan " }))).toMatchObject({ code: "ABCD2345" });
    expect(rpcs()).toEqual([["admin_create_code", { p_note: "Élan" }]]);
  });
  it("refuses a note over 120 characters", async () => {
    expect(await createCode({}, form({ note: "x".repeat(121) }))).toEqual({ error: "invalid" });
    expect(db.calls).toEqual([]);
  });
  it("cancels a code, and says when it was already used", async () => {
    expect(await cancelCode({}, form({ id: C }))).toEqual({});
    expect(rpcs()).toEqual([["admin_cancel_code", { p_code: C }]]);
    rpc = { error: { message: "code_used" } };
    expect(await cancelCode({}, form({ id: C }))).toEqual({ error: "code_used" });
    expect(await cancelCode({}, form({ id: "nope" }))).toEqual({ error: "failed" });
  });
});
