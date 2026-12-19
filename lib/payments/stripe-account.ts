import "server-only";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AdminClient } from "@/lib/booking-email";
import { stripeClient, stripeMode, type StripeMode } from "@/lib/payments/stripe-client";
import { revalidateStudioHosts } from "@/lib/studio-cache";
import { appUrl } from "@/lib/env";

// The studio's own Stripe account (Accounts v2, full dashboard). The studio pays Stripe's fees and Stripe covers
// unrecovered losses: Stripe doesn't let these responsibilities change later on an account.

export const stripeSupports = (s: { country: string; currency: string }) => s.country === "FR" && s.currency === "EUR";

export function accountState(a: Stripe.V2.Core.Account): { chargesEnabled: boolean; detailsSubmitted: boolean } {
  return {
    chargesEnabled: a.configuration?.merchant?.capabilities?.card_payments?.status === "active",
    detailsSubmitted: !(a.requirements?.entries ?? [])
      .some((e) => ["currently_due", "past_due"].includes(e.minimum_deadline.status)),
  };
}

export type ConnectState = "hidden" | "connect" | "unfinished" | "active";

/** What the payment page shows. An account made with a test key doesn't count under a live one, and a test key
 *  (localhost shares the database) never touches a live account. */
export function connectState(
  studio: { country: string; currency: string },
  account: { stripe_livemode: boolean | null; charges_enabled: boolean } | null,
  mode: StripeMode | null,
): ConnectState {
  if (!mode || !stripeSupports(studio)) return "hidden";
  if (!account) return "connect";
  if (account.stripe_livemode !== (mode === "live")) return mode === "live" ? "connect" : "hidden";
  return account.charges_enabled ? "active" : "unfinished";
}

/** Creates the studio's account if needed and returns a one-time onboarding URL.
 *  Callers must have checked that the user owns the studio. */
export async function startStripeConnect(
  studio: { id: string; slug: string; name: string; country: string; currency: string; contactEmail: string | null },
  ownerEmail: string,
  admin: AdminClient = createAdminClient(),
  stripe: Stripe = stripeClient(),
): Promise<string> {
  if (!stripeSupports(studio)) throw new Error("country_not_supported");
  const mode = stripeMode();
  if (!mode) throw new Error("stripe_not_configured");
  const livemode = mode === "live";

  const { data: row, error } = await admin.from("payment_accounts").select("stripe_account_id, stripe_livemode")
    .eq("studio_id", studio.id).eq("provider", "stripe").maybeSingle();
  if (error) throw error;
  if (row?.stripe_livemode && !livemode) throw new Error("live_account_exists");

  let accountId = row?.stripe_livemode === livemode ? row.stripe_account_id : null;
  if (!accountId) {
    const account = await stripe.v2.core.accounts.create({
      contact_email: studio.contactEmail ?? ownerEmail,
      display_name: studio.name,
      dashboard: "full",
      identity: { country: "fr" },
      defaults: { currency: "eur", responsibilities: { fees_collector: "stripe", losses_collector: "stripe" } },
      configuration: { merchant: { capabilities: { card_payments: { requested: true } } } },
    }, { idempotencyKey: `account:${studio.id}:${mode}` });
    accountId = account.id;
    const { error: saveError } = await admin.from("payment_accounts").upsert({
      studio_id: studio.id, provider: "stripe", stripe_account_id: accountId, stripe_livemode: livemode,
      charges_enabled: false, details_submitted: false, last_checked_at: null,
    }, { onConflict: "studio_id,provider" });
    if (saveError) throw saveError;
  }

  const back = (step: string) => `${appUrl()}/d/${studio.slug}/paiement/stripe?etape=${step}`;
  const link = await stripe.v2.core.accountLinks.create({
    account: accountId,
    use_case: { type: "account_onboarding", account_onboarding: { return_url: back("retour"), refresh_url: back("reprendre") } },
  });
  return link.url;
}

const noAccess = (e: unknown) => {
  const { type, code } = (e ?? {}) as { type?: string; code?: string };
  return type === "StripePermissionError" || code === "account_invalid";
};

/** Re-reads the account at Stripe (onboarding return, webhook, tick) and refreshes the public pages if it changed. */
export async function refreshStripeAccount(
  stripeAccountId: string, admin: AdminClient = createAdminClient(), stripe: Stripe = stripeClient(),
): Promise<void> {
  const { data: row, error } = await admin.from("payment_accounts").select("studio_id, stripe_livemode, charges_enabled")
    .eq("stripe_account_id", stripeAccountId).maybeSingle();
  if (error) throw error;
  if (!row || row.stripe_livemode !== (stripeMode() === "live")) return;

  let state: ReturnType<typeof accountState>;
  try {
    state = accountState(await stripe.v2.core.accounts.retrieve(stripeAccountId, { include: ["configuration.merchant", "requirements"] }));
  } catch (e) {
    // The studio disconnected us: guests must not be sent to a card payment that can't work.
    if (!noAccess(e)) throw e;
    console.error(`stripe account ${stripeAccountId}: no access`, e);
    state = { chargesEnabled: false, detailsSubmitted: false };
  }
  const { error: saveError } = await admin.from("payment_accounts").update({
    charges_enabled: state.chargesEnabled, details_submitted: state.detailsSubmitted, last_checked_at: new Date().toISOString(),
  }).eq("stripe_account_id", stripeAccountId);
  if (saveError) throw saveError;
  if (state.chargesEnabled === row.charges_enabled) return;

  const { data: studio } = await admin.from("studios").select("slug").eq("id", row.studio_id).single();
  if (studio) await revalidateStudioHosts(row.studio_id, studio.slug, admin);
}

/** Tick job, in case an event is missed: unfinished accounts every 15 minutes, active ones once a day. */
export async function runAccountChecks(now: Date, admin?: AdminClient, stripe?: Stripe): Promise<number> {
  const mode = stripeMode();
  if (!mode) return 0;
  const db = admin ?? createAdminClient();
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
  const { data, error } = await db.from("payment_accounts").select("stripe_account_id")
    .eq("provider", "stripe").eq("stripe_livemode", mode === "live").not("stripe_account_id", "is", null)
    .or(`last_checked_at.is.null,last_checked_at.lt.${ago(24 * 60)},and(charges_enabled.is.false,last_checked_at.lt.${ago(15)})`)
    .order("last_checked_at", { ascending: true, nullsFirst: true }).limit(20);
  if (error) throw error;
  let done = 0;
  for (const { stripe_account_id: id } of data ?? []) {
    try {
      await refreshStripeAccount(id!, db, stripe ?? stripeClient());
      done++;
    } catch (e) {
      console.error(`tick account ${id} failed`, e);
    }
  }
  return done;
}
