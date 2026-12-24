import "server-only";
import type Stripe from "stripe";
import type { AdminClient } from "@/lib/booking-email";
import { deliver } from "@/lib/email/deliver";
import { renderLinkEmail } from "@/lib/email/templates";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { stripeClient, stripeMode } from "@/lib/payments/stripe-client";
import { revalidateStudioHosts } from "@/lib/studio-cache";

// What studios pay the platform by card, on the platform's own Stripe account (their guests' deposits are in stripe.ts).

const OVER: Stripe.Subscription.Status[] = ["canceled", "incomplete_expired"];
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();
const idOf = (x: string | { id: string }) => (typeof x === "string" ? x : x.id);

/** Copies a subscription as Stripe has it now. Asks Stripe instead of trusting an event, so order and repeats don't matter. */
export async function syncSubscription(admin: AdminClient, subscriptionId: string): Promise<void> {
  const stripe = stripeClient();
  const sub = await stripe.subscriptions.retrieve(subscriptionId);
  const studioId = sub.metadata.studio_id;
  if (!studioId || sub.status === "incomplete") return;

  const { data: row, error } = await admin.from("subscriptions").select("stripe_subscription_id, stripe_livemode").eq("studio_id", studioId).maybeSingle();
  if (error) throw error;
  if (!row) { console.error(`subscription ${sub.id}: no studio ${studioId}`); return; }
  const stored = row.stripe_livemode === sub.livemode ? row.stripe_subscription_id : null;
  const over = OVER.includes(sub.status);
  if (over && stored !== sub.id) return;
  if (stored && stored !== sub.id && !OVER.includes((await stripe.subscriptions.retrieve(stored)).status)) {
    return cancelSecond(admin, stripe, studioId, sub.id, stored);
  }

  // The end of the last period that was paid. Never the subscription's own period: it moves on even when the card is refused.
  const { data: invoices } = await stripe.invoices.list({ subscription: sub.id, status: "paid", limit: 24 });
  const paid = invoices.map((i) => ({ invoice: i, until: Math.max(0, ...i.lines.data.map((l) => l.period.end)) }));
  const until = Math.max(0, ...paid.map((p) => p.until));
  const { data: answer, error: failed } = await admin.rpc("billing_card_sync", {
    p_studio: studioId, p_customer: idOf(sub.customer), p_subscription: over ? null : sub.id, p_livemode: sub.livemode,
    p_paid_until: until ? iso(until) : null,
    p_payments: paid.filter((p) => p.invoice.amount_paid > 0).map(({ invoice: i, until: end }) => ({
      invoice: i.id, amount_minor: i.amount_paid, currency: i.currency, paid_until: iso(end), paid_at: iso(i.status_transitions.paid_at ?? i.created),
    })),
  });
  if (failed) throw failed;
  if (answer === "reopened") {
    const { data: studio } = await admin.from("studios").select("slug").eq("id", studioId).maybeSingle();
    if (studio) await revalidateStudioHosts(studioId, studio.slug, admin);
  }
}

/** Two tabs, two subscriptions: the first stays. Told before cancelling, since what the second charged is refunded by hand. */
async function cancelSecond(admin: AdminClient, stripe: Stripe, studioId: string, extra: string, kept: string) {
  const { data: studio } = await admin.from("studios").select("name").eq("id", studioId).maybeSingle();
  const to = process.env.PLATFORM_EMAIL_ALERT;
  const t = fr.billing.double;
  console.error(`second subscription ${extra} for studio ${studioId}, kept ${kept}`);
  if (to) {
    await deliver({
      fromName: fr.app.name, to, idempotencyKey: `billing-double:${extra}`,
      content: renderLinkEmail({
        heading: t.title, subject: t.title, intro: fill(t.text, { studio: studio?.name ?? studioId, extra, kept }), cta: t.cta,
        url: `https://dashboard.stripe.com/${stripeMode() === "live" ? "" : "test/"}subscriptions/${extra}`, outro: t.outro,
      }),
    });
  }
  await stripe.subscriptions.cancel(extra);
}

/** Asks Stripe again about the studio's card, for the tick and the way back from Stripe. */
export async function refreshCard(admin: AdminClient, studioId: string): Promise<void> {
  const { data, error } = await admin.from("subscriptions").select("stripe_subscription_id, stripe_livemode").eq("studio_id", studioId).maybeSingle();
  if (error) throw error;
  if (data?.stripe_subscription_id && data.stripe_livemode === (stripeMode() === "live")) await syncSubscription(admin, data.stripe_subscription_id);
}
