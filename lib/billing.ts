import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import type { Billing } from "@/lib/billing-rules";
import { stripeMode } from "@/lib/payments/stripe-client";

export type SubscriptionView = Billing & { customer: string | null };
type Row = Pick<Database["public"]["Tables"]["subscriptions"]["Row"],
  "price_minor" | "current_period_end" | "auto_suspended_at" | "stripe_customer_id" | "stripe_subscription_id" | "stripe_livemode">;
export const BILLING_COLUMNS = "price_minor, current_period_end, auto_suspended_at, stripe_customer_id, stripe_subscription_id, stripe_livemode";

/** No row = free. What the other kind of Stripe key made (test or live) is ignored. */
export function toBilling(row: Row | null): SubscriptionView {
  const mode = stripeMode();
  const same = !!row && mode !== null && row.stripe_livemode === (mode === "live");
  return {
    priceMinor: row?.price_minor ?? null, due: row?.current_period_end ? new Date(row.current_period_end) : null,
    card: same && row.stripe_subscription_id !== null, autoSuspended: !!row?.auto_suspended_at,
    customer: same ? row.stripe_customer_id : null,
  };
}

/** Owners and admins only (RLS): for anyone else there is no row, so check the role first. */
export async function readBilling(supabase: SupabaseClient<Database>, studioId: string): Promise<SubscriptionView> {
  const { data, error } = await supabase.from("subscriptions").select(BILLING_COLUMNS).eq("studio_id", studioId).maybeSingle();
  if (error) throw new Error(`billing: ${error.message}`);
  return toBilling(data);
}

export async function readPayments(supabase: SupabaseClient<Database>, studioId: string) {
  const { data, error } = await supabase.from("subscription_payments")
    .select("amount_minor, currency, method, reference, paid_until, created_at")
    .eq("studio_id", studioId).order("created_at", { ascending: false }).limit(24);
  if (error) throw new Error(`billing payments: ${error.message}`);
  return data.map((p) => ({
    amountMinor: p.amount_minor, currency: p.currency, method: p.method, reference: p.reference,
    paidUntil: new Date(p.paid_until), createdAt: new Date(p.created_at),
  }));
}
export type SubscriptionPayment = Awaited<ReturnType<typeof readPayments>>[number];
