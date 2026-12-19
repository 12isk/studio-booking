import "server-only";
import type { StudioContext } from "@/lib/dashboard";
import { startStripeConnect } from "@/lib/payments/stripe-account";

/** A fresh onboarding link for the studio in `ctx`. Owner only: the account row is written with the service role. */
export async function openStripeConnect(ctx: StudioContext): Promise<string> {
  if (ctx.role !== "owner") throw new Error("not_allowed");
  return startStripeConnect(ctx.studio);
}
