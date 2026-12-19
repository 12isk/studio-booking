import "server-only";
import type { PaymentProvider } from "@/lib/payments/types";

/** Card deposits on the studio's own Stripe account (direct charges, hosted Checkout). */
export const stripeProvider: PaymentProvider = {
  id: "stripe",
  async createDeposit() {
    throw new Error("provider_not_implemented");
  },
  async refund() {
    throw new Error("provider_not_implemented");
  },
};
