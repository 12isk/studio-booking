import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/request-host", () => ({ requestStudioHost: async () => "x", requestStudioOrigin: async () => "http://x" }));
vi.mock("@/lib/public-booking", () => ({ loadCatalog: async () => null, loadBusy: vi.fn(), loadPaymentAccounts: vi.fn() }));
vi.mock("@/lib/payments", () => ({ activeAccount: vi.fn(), holdMinutesFor: vi.fn(), providerFor: vi.fn() }));
vi.mock("@/lib/payments/stripe-client", () => ({ stripeMode: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/email/send", () => ({ sendBookingEmail: vi.fn() }));
vi.mock("@/lib/booking-email", () => ({ sessionLabels: vi.fn(), studioLogoUrl: vi.fn() }));
vi.mock("@/lib/env", () => ({ appUrl: () => "http://x", env: {} }));

import { createHold } from "@/app/s/[host]/reserver/actions";

const typed = { name: "Awa", phone: "0700000001", email: "awa@example.com", note: "Bonjour", addonIds: ["a1", "a2"] };
const form = () => {
  const f = new FormData();
  for (const [k, v] of Object.entries(typed)) for (const x of [v].flat()) f.append(k, x);
  return f;
};

describe("a refused booking keeps what the guest typed", () => {
  // React resets a form once its action has run. The options would look unticked while the price still counted them.
  it("once the page is ready: the form is not reset", () => {
    const source = readFileSync("app/s/[host]/reserver/details-form.tsx", "utf8");
    expect(/<form action=\{action\}.*/.exec(source)?.[0]).toContain("onReset={(e) => e.preventDefault()}");
  });

  // Sent before the JavaScript is ready (slow phones), the form reloads the page: only the answer can bring it back.
  it("before the page is ready: the answer carries it", async () => {
    expect(await createHold({ status: "idle" }, form())).toEqual({ status: "error", error: "invalid", typed });
  });

  it("and the form fills itself from the answer", () => {
    const source = readFileSync("app/s/[host]/reserver/details-form.tsx", "utf8");
    for (const field of ["name", "phone", "email", "note"]) expect(source).toContain(`defaultValue={typed?.${field}}`);
    expect(source).toContain("defaultChecked={typed?.addonIds.includes(a.id)}");
  });
});
