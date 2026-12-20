import { expect, it, vi } from "vitest";

vi.mock("@/components/auth-card", () => ({ AuthCard: () => null, authPrimary: "" }));
vi.mock("@/lib/invitations", () => ({ readInvitation: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSessionClient: vi.fn() }));
vi.mock("@/app/invitation/[token]/actions", () => ({ switchAccount: vi.fn() }));
vi.mock("@/app/invitation/[token]/form", () => ({ AcceptForm: () => null, CreateAccountForm: () => null }));
const { metadata } = await import("@/app/invitation/[token]/page");

// Under "no-referrer" a form sent before the page's JavaScript has loaded carries `Origin: null`, and Next refuses
// the server action (500). "same-origin" still keeps the token in the address away from every other site.
it("keeps the token from other sites without breaking the form on a slow phone", () => {
  expect(metadata.referrer).toBe("same-origin");
  expect(metadata.robots).toEqual({ index: false });
});
