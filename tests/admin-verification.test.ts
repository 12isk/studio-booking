import { beforeEach, describe, expect, it, vi } from "vitest";

let user: { id: string } | null = { id: "u1" };
let state = "needs_code";
let factors: { id: string; status: string; factor_type: string }[] = [];
const mfa = {
  listFactors: vi.fn(async () => ({ data: { all: factors, totp: factors.filter((f) => f.status === "verified") }, error: null })),
  unenroll: vi.fn(async () => ({ data: {}, error: null as null | { code: string } })),
  enroll: vi.fn(async () => ({ data: { id: "f-new", totp: { qr_code: "data:image/svg+xml;utf-8,<svg/>", secret: "S" } }, error: null as null | { code: string } })),
  challengeAndVerify: vi.fn(async () => ({ data: {}, error: null as null | { code: string } })),
};
const calls: string[] = [];
const rpc = vi.fn(async (fn: string) => {
  calls.push(fn);
  return fn === "admin_state" ? { data: state, error: null } : { data: null, error: confirmFails ? { code: "XX000" } : null };
});
let confirmFails = false;
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); }, notFound: () => { throw new Error("NOT_FOUND"); },
}));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test" }));
vi.mock("@/lib/supabase/server", () => ({
  createSessionClient: async () => ({ auth: { getUser: async () => ({ data: { user } }), mfa }, rpc }),
}));
const { startSetup, verifyCode } = await import("@/app/admin/verification/actions");

const F = "11111111-1111-4111-8111-111111111111";
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const enter = (code: string, next?: string) => verifyCode({}, form({ factor: F, code, ...(next ? { next } : {}) }));

beforeEach(() => {
  user = { id: "u1" }; state = "needs_code"; factors = []; calls.length = 0; confirmFails = false;
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("verifyCode", () => {
  it("accepts the code with spaces, then opens the admin", async () => {
    await expect(enter("123 456")).rejects.toThrow(/^REDIRECT \/admin$/);
    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: F, code: "123456" });
  });
  it("goes back to the page that asked for it, on this site only", async () => {
    await expect(enter("123456", "/admin/securite")).rejects.toThrow("REDIRECT /admin/securite");
    await expect(enter("123456", "//evil.example")).rejects.toThrow(/^REDIRECT \/admin$/);
    await expect(enter("123456", "/connexion/nouveau-mot-de-passe")).rejects.toThrow("REDIRECT /connexion/nouveau-mot-de-passe");
    await expect(enter("123456", "/connexion")).rejects.toThrow(/^REDIRECT \/admin$/);
  });
  // Passkeys count from that moment. Supabase's own date moves at every code entry, so it can't be used.
  it("records that the code was confirmed, only once Supabase has accepted it", async () => {
    mfa.challengeAndVerify.mockImplementationOnce(async () => { calls.push("verify"); return { data: {}, error: null }; });
    await expect(enter("123456")).rejects.toThrow("REDIRECT");
    expect(calls).toEqual(["admin_state", "verify", "admin_code_confirmed"]);
  });
  it("records nothing for a wrong code", async () => {
    mfa.challengeAndVerify.mockResolvedValueOnce({ data: {}, error: { code: "mfa_verification_failed" } });
    await enter("123456");
    expect(calls).toEqual(["admin_state"]);
  });
  it("still opens the admin when the record fails: only passkeys wait for the next code", async () => {
    confirmFails = true;
    await expect(enter("123456")).rejects.toThrow(/^REDIRECT \/admin$/);
    expect(console.error).toHaveBeenCalled();
  });
  it.each(["12345", "1234567", "abcdef", ""])("refuses %j without asking Supabase", async (code) => {
    expect(await enter(code)).toEqual({ error: "wrong" });
    expect(mfa.challengeAndVerify).not.toHaveBeenCalled();
  });
  it("tells a wrong code from a failure", async () => {
    mfa.challengeAndVerify.mockResolvedValueOnce({ data: {}, error: { code: "mfa_verification_failed" } });
    expect(await enter("123456")).toEqual({ error: "wrong" });
    mfa.challengeAndVerify.mockResolvedValueOnce({ data: {}, error: { code: "over_request_rate_limit" } });
    expect(await enter("123456")).toEqual({ error: "failed" });
  });
  it("does nothing for someone who isn't an admin", async () => {
    state = "none";
    await expect(enter("123456")).rejects.toThrow("NOT_FOUND");
    expect(mfa.challengeAndVerify).not.toHaveBeenCalled();
  });
});

describe("startSetup", () => {
  it("removes unfinished attempts, then returns a QR code and its key", async () => {
    factors = [{ id: "f-old", status: "unverified", factor_type: "totp" }];
    expect(await startSetup()).toEqual({ factorId: "f-new", qr: "data:image/svg+xml;utf-8,<svg/>", secret: "S" });
    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: "f-old" });
  });
  it("never replaces a phone that is already set up", async () => {
    factors = [{ id: "f1", status: "verified", factor_type: "totp" }];
    expect(await startSetup()).toEqual({ error: "failed" });
    expect(mfa.enroll).not.toHaveBeenCalled();
    expect(mfa.unenroll).not.toHaveBeenCalled();
  });
  it("does nothing for someone who isn't an admin", async () => {
    state = "none";
    await expect(startSetup()).rejects.toThrow("NOT_FOUND");
    expect(mfa.enroll).not.toHaveBeenCalled();
  });
});
