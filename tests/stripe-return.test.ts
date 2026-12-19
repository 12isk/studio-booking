import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { fakeDb } from "./fake-db";

let studio: { id: string; slug: string; status: string };
const refresh = vi.fn();
vi.mock("@/lib/dashboard", () => ({ getStudioContext: async () => ({ role: "owner", studio }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => fakeDb(() => ({ data: { stripe_account_id: "acct_1" } })).client }));
vi.mock("@/lib/payments/stripe-account", () => ({ refreshStripeAccount: refresh, startStripeConnect: vi.fn() }));
const { GET } = await import("@/app/d/[slug]/paiement/stripe/route");

const landing = async () => {
  const res = await GET(new NextRequest("http://localhost:3000/d/studio-x/paiement/stripe?etape=retour"), { params: Promise.resolve({ slug: "studio-x" }) });
  const to = new URL(res.headers.get("location")!);
  return to.pathname + to.search;
};

beforeEach(() => { refresh.mockReset(); vi.spyOn(console, "error").mockImplementation(() => {}); });

describe("back from Stripe", () => {
  it.each([["draft", "/onboarding/studio-x/paiements"], ["live", "/d/studio-x/paiement"]])("a %s studio lands on %s", async (status, page) => {
    studio = { id: "s1", slug: "studio-x", status };
    expect(await landing()).toBe(page);
    refresh.mockRejectedValue(new Error("stripe down"));
    expect(await landing()).toBe(`${page}?stripe=erreur`);
  });
});
