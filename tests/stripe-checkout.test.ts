import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.fn();
vi.mock("@/lib/payments/stripe-client", () => ({ stripeClient: () => ({ checkout: { sessions: { create } } }) }));
const { stripeProvider } = await import("@/lib/payments/stripe");
import type { DepositRequest, PaymentAccount } from "@/lib/payments/types";

const account: PaymentAccount = {
  id: "pa", studio_id: "s1", provider: "stripe", charges_enabled: true, hold_minutes: null, manual_instructions: null,
  cinetpay_site_id: null, stripe_account_id: "acct_1", stripe_livemode: false,
};
const req: DepositRequest = {
  bookingId: "b1", reference: "AB12CD34", amountMinor: 1200, currency: "EUR",
  guest: { name: "Camille Durand", phone: "+33612345678", email: "camille@example.invalid" },
  returnUrl: "https://studio.test/reserver/retour?resa=b1", label: "Acompte · Studio A", locale: "fr",
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-16T09:00:00Z") });
  create.mockReset().mockResolvedValue({ id: "cs_1", url: "https://checkout.stripe.com/c/1" });
});
afterEach(() => vi.useRealTimers());

describe("stripeProvider.createDeposit", () => {
  it("opens a card-only Checkout on the studio's account and returns its link", async () => {
    expect(await stripeProvider.createDeposit(account, req)).toEqual({ kind: "redirect", redirectUrl: "https://checkout.stripe.com/c/1", providerRef: "cs_1" });
    const [params, options] = create.mock.calls[0];
    expect(options).toEqual({ stripeAccount: "acct_1", idempotencyKey: "checkout:b1" });
    expect(params).toMatchObject({
      mode: "payment", allowed_payment_method_types: ["card"], adaptive_pricing: { enabled: false }, locale: "fr",
      customer_email: "camille@example.invalid", success_url: req.returnUrl, cancel_url: req.returnUrl,
      expires_at: Date.parse("2027-01-16T09:31:00Z") / 1000,
      metadata: { booking_id: "b1", reference: "AB12CD34" },
      payment_intent_data: { metadata: { booking_id: "b1", reference: "AB12CD34" } },
      line_items: [{ quantity: 1, price_data: { currency: "eur", unit_amount: 1200, product_data: { name: "Acompte · Studio A" } } }],
    });
  });
  it("takes no platform fee and sends neither the guest's name nor phone", async () => {
    await stripeProvider.createDeposit(account, req);
    const sent = JSON.stringify(create.mock.calls[0]);
    expect(sent).not.toContain("application_fee");
    expect(sent).not.toContain("Camille Durand");
    expect(sent).not.toContain("612345678");
  });
  it("fails when Stripe returns no link", async () => {
    create.mockResolvedValue({ id: "cs_1", url: null });
    await expect(stripeProvider.createDeposit(account, req)).rejects.toThrow("checkout_without_url");
  });
});
