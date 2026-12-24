import { beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, type Call, type Reply } from "./fake-db";

let user: { id: string; email: string } | null;
let member: "owner" | "staff" | null;
let state: string;
let visible: boolean;
let visit: Reply;
let db: ReturnType<typeof fakeDb>;
const respond = (c: Call): Reply =>
  c.table === "studios" ? { data: visible ? [{ id: "s1", slug: "elan", name: "Élan" }] : [] }
    : c.table === "studio_members" ? { data: member ? [{ studio_id: "s1", role: member }] : [] }
      : c.table === "rpc:admin_state" ? { data: state } : visit;
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); }, notFound: () => { throw new Error("NOT_FOUND"); },
}));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test" }));
vi.mock("@/lib/supabase/server", () => ({
  createSessionClient: async () => ({ ...db.client, auth: { getUser: async () => ({ data: { user } }) } }),
}));
const { getStudioContext } = await import("@/lib/dashboard");
const visits = () => db.calls.filter((c) => c.table === "rpc:admin_note_visit").map((c) => arg(c, "args")![0]);

beforeEach(() => {
  user = { id: "u1", email: "delivered@resend.dev" }; member = null; state = "none"; visible = true; visit = {};
  db = fakeDb(respond);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getStudioContext", () => {
  it("keeps a team member's own role, even for an admin, and records nothing", async () => {
    member = "staff"; state = "ok";
    expect(await getStudioContext("elan")).toMatchObject({ role: "staff", asAdmin: false });
    expect(visits()).toEqual([]);
  });
  it("lets an admin in as owner, and records the visit", async () => {
    state = "ok";
    expect(await getStudioContext("elan")).toMatchObject({ role: "owner", asAdmin: true });
    expect(visits()).toEqual([{ p_studio: "s1" }]);
  });
  it.each([true, false])("asks an admin for the code first (studio visible: %s)", async (v) => {
    state = "needs_code"; visible = v;
    await expect(getStudioContext("elan")).rejects.toThrow("REDIRECT /admin/verification?next=%2Fd%2Felan");
    expect(visits()).toEqual([]);
  });
  it("hides a live studio from someone who is neither", async () => {
    await expect(getStudioContext("elan")).rejects.toThrow("NOT_FOUND");
  });
  it("is a 404 for an admin when the studio doesn't exist", async () => {
    state = "ok"; visible = false;
    await expect(getStudioContext("elan")).rejects.toThrow("NOT_FOUND");
  });
  it("opens nothing when the visit can't be recorded", async () => {
    state = "ok"; visit = { error: { message: "boom" } };
    await expect(getStudioContext("elan")).rejects.toThrow("boom");
  });
});
