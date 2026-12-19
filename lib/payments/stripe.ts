import "server-only";
import type Stripe from "stripe";
import { stripeClient } from "@/lib/payments/stripe-client";
import type { PaymentProvider } from "@/lib/payments/types";

/** Checkout can't expire in under 30 minutes; the tick closes the session as soon as the hold is over. */
const CHECKOUT_MINUTES = 31;

/** Refunds part or all of a card payment. Safe to repeat: two runs of the same try share a key, and a later try
 *  first looks for a refund an earlier one made. Each try has its own key because Stripe stores a failed answer
 *  under the key for a day and would only replay it. */
export async function sendRefund(stripe: Stripe, r: {
  stripeAccount: string; paymentIntent: string | null; amountMinor: number; refundId: string; attempts: number;
}): Promise<Stripe.Refund> {
  if (!r.paymentIntent) throw new Error("payment_intent_missing");
  const { stripeAccount } = r;
  if (r.attempts > 0) {
    const { data } = await stripe.refunds.list({ payment_intent: r.paymentIntent, limit: 100 }, { stripeAccount });
    const made = data.find((x) => x.metadata?.refund_id === r.refundId);
    if (made) return made;
  }
  return stripe.refunds.create(
    { payment_intent: r.paymentIntent, amount: r.amountMinor, metadata: { refund_id: r.refundId } },
    { stripeAccount, idempotencyKey: `refund:${r.refundId}${r.attempts > 0 ? `:${r.attempts}` : ""}` },
  );
}

/** Card deposits on the studio's own Stripe account (direct charges, hosted Checkout, no platform fee). */
export const stripeProvider: PaymentProvider = {
  id: "stripe",
  async createDeposit(account, req) {
    if (!account.stripe_account_id) throw new Error("stripe_account_missing");
    const metadata = { booking_id: req.bookingId, reference: req.reference };
    // The email is the only thing about the guest that goes to Stripe.
    const session = await stripeClient().checkout.sessions.create({
      mode: "payment",
      allowed_payment_method_types: ["card"],
      adaptive_pricing: { enabled: false },
      line_items: [{
        quantity: 1,
        price_data: { currency: req.currency.toLowerCase(), unit_amount: req.amountMinor, product_data: { name: req.label } },
      }],
      customer_email: req.guest.email,
      locale: req.locale,
      expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_MINUTES * 60,
      success_url: req.returnUrl,
      cancel_url: req.returnUrl,
      metadata,
      payment_intent_data: { metadata },
    }, { stripeAccount: account.stripe_account_id, idempotencyKey: `checkout:${req.bookingId}` });
    if (!session.url) throw new Error("checkout_without_url");
    return { kind: "redirect", redirectUrl: session.url, providerRef: session.id };
  },
  /** The tick sends refunds itself (lib/payments/stripe-jobs.ts), because a refund is asked for in SQL. */
  async refund() {
    throw new Error("refunds_run_in_the_tick");
  },
};
