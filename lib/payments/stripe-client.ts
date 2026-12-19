import "server-only";
import Stripe from "stripe";

export type StripeMode = "live" | "test";

/** Which kind of secret (or restricted) key this server has; null without one. */
export function stripeMode(key: string | undefined = process.env.STRIPE_SECRET_KEY): StripeMode | null {
  const kind = key?.match(/^(?:sk|rk)_(live|test)_/)?.[1];
  return kind ? (kind as StripeMode) : null;
}

let cached: { key: string; client: Stripe } | null = null;

export function stripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || !stripeMode(key)) throw new Error("stripe_not_configured");
  if (cached?.key !== key) cached = { key, client: new Stripe(key, { timeout: 15_000, maxNetworkRetries: 2 }) };
  return cached.client;
}
