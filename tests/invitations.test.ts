import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, first, type Call, type Reply } from "./fake-db";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("use the fake db"); } }));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test" }));
vi.mock("@/lib/email/deliver", () => ({ deliver: vi.fn() }));
const { deliver } = await import("@/lib/email/deliver");
const { acceptAs, acceptWithPassword, hashToken, newToken, readInvitation, startSignup } = await import("@/lib/invitations");
type Admin = NonNullable<Parameters<typeof startSignup>[2]>;
const send = vi.mocked(deliver);

const TOKEN = "tok_abc";
const HASH = createHash("sha256").update(TOKEN).digest("hex");
const PASSWORD = "longenough";
const in1h = () => new Date(Date.now() + 3600_000).toISOString();

const invite = (over: object = {}) => ({
  kind: "signup", email: "ada@example.invalid", expires_at: in1h(), accepted_at: null, studios: null,
  signup_codes: { claimed_by: null }, ...over,
});

function setup(respond: (c: Call) => Reply, created: { data?: unknown; error?: unknown } = { data: { user: { id: "u1" } }, error: null }) {
  const { calls, client } = fakeDb(respond);
  const createUser = vi.fn(async () => created);
  const updateUserById = vi.fn();
  const admin = { ...client, auth: { admin: { createUser, updateUserById } } } as unknown as Admin;
  return { calls, admin, createUser, updateUserById };
}
const withInvite = (row: object | null, accept: Reply = { data: { kind: "signup", slug: null } }) => (c: Call): Reply =>
  c.table === "invitations" ? { data: row } : c.table === "rpc:accept_invitation" ? accept : {};

beforeEach(() => { send.mockReset().mockResolvedValue("sent"); vi.spyOn(console, "error").mockImplementation(() => {}); });

describe("tokens", () => {
  it("are long, unique, URL-safe, and hash to what the database stores", () => {
    const a = newToken();
    expect(a.token).toMatch(/^[\w-]{43}$/);
    expect(newToken().token).not.toBe(a.token);
    expect(a.hash).toBe(hashToken(a.token));
    expect(hashToken(TOKEN)).toBe(HASH);
  });
});

describe("startSignup", () => {
  it("stores only the hash and emails the link", async () => {
    const { calls, admin } = setup(() => ({ data: "ok" }));
    expect(await startSignup("abcd-2345", "Ada@Example.invalid", admin)).toBe("sent");
    const mail = send.mock.calls[0][0];
    const token = mail.content.text.match(/https:\/\/app\.test\/invitation\/([\w-]+)/)![1];
    const sent = arg(calls[0], "args")![0] as Record<string, string>;
    expect(sent.p_token_hash).toBe(hashToken(token));
    expect(JSON.stringify(calls)).not.toContain(token);
    expect(mail.to).toBe("ada@example.invalid");
  });
  it.each(["invalid_code", "too_many"] as const)("sends nothing for %s", async (answer) => {
    const { admin } = setup(() => ({ data: answer }));
    expect(await startSignup("nope", "ada@example.invalid", admin)).toBe(answer);
    expect(send).not.toHaveBeenCalled();
  });
  it("says so when the email or the database fails", async () => {
    send.mockResolvedValue("failed");
    expect(await startSignup("c", "a@example.invalid", setup(() => ({ data: "ok" })).admin)).toBe("failed");
    expect(await startSignup("c", "a@example.invalid", setup(() => ({ error: { message: "x" } })).admin)).toBe("failed");
  });
});

describe("readInvitation", () => {
  it("looks the link up by hash and writes nothing", async () => {
    const { calls, admin } = setup(withInvite(invite({ kind: "member", studios: { name: "Studio X" } })));
    expect(await readInvitation(TOKEN, admin)).toEqual({ kind: "member", email: "ada@example.invalid", studioName: "Studio X", state: "open" });
    expect(arg(calls[0], "eq")).toEqual(["token_hash", HASH]);
    expect(calls.map(first)).toEqual(["select"]);
  });
  it("tells open, expired and accepted links apart", async () => {
    const past = new Date(Date.now() - 1000).toISOString();
    expect((await readInvitation(TOKEN, setup(withInvite(invite({ expires_at: past }))).admin))?.state).toBe("expired");
    expect((await readInvitation(TOKEN, setup(withInvite(invite({ expires_at: past, accepted_at: past }))).admin))?.state).toBe("accepted");
    expect(await readInvitation(TOKEN, setup(withInvite(null)).admin)).toBeNull();
  });
});

describe("acceptWithPassword", () => {
  it("creates the account with the invitation's email, then accepts", async () => {
    const { calls, admin, createUser } = setup(withInvite(invite()));
    expect(await acceptWithPassword(TOKEN, PASSWORD, admin)).toEqual({ ok: true, email: "ada@example.invalid", next: "/onboarding" });
    expect(createUser).toHaveBeenCalledWith({ email: "ada@example.invalid", password: PASSWORD, email_confirm: true });
    expect(arg(calls.at(-1)!, "args")![0]).toEqual({ p_token_hash: HASH, p_user: "u1" });
  });
  it("sends a member to the studio", async () => {
    const { admin } = setup(withInvite(invite({ kind: "member", signup_codes: null }), { data: { kind: "member", slug: "studio-x" } }));
    expect(await acceptWithPassword(TOKEN, PASSWORD, admin)).toMatchObject({ ok: true, next: "/d/studio-x" });
  });
  it.each([
    ["unknown", null, "invite_invalid"],
    ["already accepted", invite({ accepted_at: in1h() }), "invite_invalid"],
    ["expired", invite({ expires_at: new Date(Date.now() - 1000).toISOString() }), "invite_expired"],
    ["whose code was used meanwhile", invite({ signup_codes: { claimed_by: "someone" } }), "code_used"],
  ])("creates no account for a link %s", async (_name, row, error) => {
    const { admin, createUser } = setup(withInvite(row));
    expect(await acceptWithPassword(TOKEN, PASSWORD, admin)).toEqual({ ok: false, error });
    expect(createUser).not.toHaveBeenCalled();
  });
  it("never touches an account that exists", async () => {
    const { calls, admin, updateUserById } = setup(withInvite(invite()), { data: { user: null }, error: { code: "email_exists" } });
    expect(await acceptWithPassword(TOKEN, PASSWORD, admin)).toEqual({ ok: false, error: "account_exists" });
    expect(updateUserById).not.toHaveBeenCalled();
    expect(calls.some((c) => c.table === "rpc:accept_invitation")).toBe(false);
  });
  it("passes on password problems and database refusals", async () => {
    const weak = setup(withInvite(invite()), { data: { user: null }, error: { code: "weak_password" } });
    expect(await acceptWithPassword(TOKEN, PASSWORD, weak.admin)).toEqual({ ok: false, error: "weak" });
    const raced = setup(withInvite(invite(), { error: { message: "code_used" } }));
    expect(await acceptWithPassword(TOKEN, PASSWORD, raced.admin)).toEqual({ ok: false, error: "code_used" });
  });
});

describe("acceptAs", () => {
  it("accepts for the signed-in user", async () => {
    const { admin } = setup(withInvite(invite()));
    expect(await acceptAs(TOKEN, "u2", admin)).toEqual({ ok: true, next: "/onboarding" });
  });
  it("reports another email, and hides unexpected errors", async () => {
    expect(await acceptAs(TOKEN, "u2", setup(withInvite(invite(), { error: { message: "invite_other_email" } })).admin))
      .toEqual({ ok: false, error: "invite_other_email" });
    expect(await acceptAs(TOKEN, "u2", setup(withInvite(invite(), { error: { message: "connection reset" } })).admin))
      .toEqual({ ok: false, error: "failed" });
  });
});
