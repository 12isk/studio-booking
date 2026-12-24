import type Stripe from "stripe";
import { syncSubscription } from "@/lib/payments/stripe-billing";
import { receiveStripe, type StripeHandler } from "@/lib/payments/stripe-webhook";

// Events from the platform's own account: what studios pay us. Never those of a studio's account.

type Id = string | { id: string } | null | undefined;
const sync = (find: (object: Stripe.Event.Data.Object) => Id): StripeHandler => async (admin, event) => {
  const found = find(event.data.object);
  if (found) await syncSubscription(admin, typeof found === "string" ? found : found.id);
};
const onSubscription = sync((o) => o as Stripe.Subscription);

export const POST = (request: Request) => receiveStripe(request, {
  secret: process.env.STRIPE_BILLING_WEBHOOK_SECRET,
  accepts: (event) => !event.account,
  handlers: {
    "checkout.session.completed": sync((o) => (o as Stripe.Checkout.Session).subscription),
    "customer.subscription.updated": onSubscription,
    "customer.subscription.deleted": onSubscription,
    "invoice.paid": sync((o) => (o as Stripe.Invoice).parent?.subscription_details?.subscription),
  },
});
