import type Stripe from "stripe";
import { settleCheckout } from "@/lib/payments/settle";
import { refreshStripeAccount } from "@/lib/payments/stripe-account";
import { applyRefundUpdate } from "@/lib/payments/stripe-jobs";
import { receiveStripe, type StripeHandler } from "@/lib/payments/stripe-webhook";

// Events from the studios' connected accounts (`accepts` guarantees event.account).

const onAccount: StripeHandler = (admin, event) => refreshStripeAccount(event.account!, admin);
const onRefund: StripeHandler = (admin, event) => applyRefundUpdate(admin, event.data.object as Stripe.Refund, event.account!);

export const POST = (request: Request) => receiveStripe(request, {
  secret: process.env.STRIPE_WEBHOOK_SECRET,
  accepts: (event) => !!event.account,
  handlers: {
    "checkout.session.completed": (admin, event) => settleCheckout(admin, event.data.object as Stripe.Checkout.Session, event.account!),
    "refund.updated": onRefund,
    "refund.failed": onRefund,
    "account.updated": onAccount,
    "account.application.deauthorized": onAccount,
  },
});
