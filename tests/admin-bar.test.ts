import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

let user: { id: string } | null;
let asAdmin: boolean;
const getStudioContext = vi.fn(async () => ({ asAdmin, studio: { name: "Élan" } }));
vi.mock("@/lib/dashboard", () => ({ getStudioContext }));
vi.mock("@/lib/supabase/server", () => ({ createSessionClient: async () => ({ auth: { getUser: async () => ({ data: { user } }) } }) }));
const { AdminBar } = await import("@/components/admin-bar");
const html = async () => renderToStaticMarkup(await AdminBar({ params: Promise.resolve({ slug: "elan" }) }));

beforeEach(() => { user = { id: "u1" }; asAdmin = true; getStudioContext.mockClear(); });

it("tells an admin whose studio they are in, with the way out", async () => {
  expect(await html()).toContain("Vous êtes dans Élan en tant qu&#x27;administrateur.");
  expect(await html()).toContain('href="/admin/studios/elan"');
});
it("shows nothing to the studio's own team", async () => {
  asAdmin = false;
  expect(await html()).toBe("");
});
it("leaves a signed-out visitor to the page, which knows where to send them back", async () => {
  user = null;
  expect(await html()).toBe("");
  expect(getStudioContext).not.toHaveBeenCalled();
});
