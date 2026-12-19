import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { signInWithPassword: vi.fn(), signInWithOtp: vi.fn() };
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); } }));
vi.mock("@/lib/supabase/server", () => ({ createSessionClient: async () => ({ auth }) }));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test" }));
const { sendMagicLink, signInWithPassword } = await import("@/app/connexion/actions");

const form = (next?: string) => {
  const f = new FormData();
  f.set("email", "ada@example.invalid");
  f.set("password", "longenough");
  if (next !== undefined) f.set("next", next);
  return f;
};
beforeEach(() => {
  auth.signInWithPassword.mockReset().mockResolvedValue({ error: null });
  auth.signInWithOtp.mockReset().mockResolvedValue({ error: null });
});

describe("sign-in keeps where the person was going", () => {
  it.each([
    [undefined, "/d"], ["/invitation/abc", "/invitation/abc"], ["//evil.com", "/d"], ["https://evil.com/x", "/d"],
  ])("password: next=%s goes to %s", async (next, to) => {
    await expect(signInWithPassword({}, form(next))).rejects.toThrow(`REDIRECT ${to}`);
  });
  it.each([
    [undefined, "%2Fd"], ["/invitation/abc", "%2Finvitation%2Fabc"], ["//evil.com", "%2Fd"],
  ])("email link: next=%s", async (next, encoded) => {
    await sendMagicLink({}, form(next));
    expect(auth.signInWithOtp.mock.calls[0][0].options.emailRedirectTo).toBe(`https://app.test/auth/callback?next=${encoded}`);
  });
});
