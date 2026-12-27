import "server-only";
import type Stripe from "stripe";
import { BILLING_COLUMNS, toBilling } from "@/lib/billing";
import { closesOn, trialEnd } from "@/lib/billing-rules";
import type { AdminClient } from "@/lib/booking-email";
import { deliver } from "@/lib/email/deliver";
import { renderLinkEmail } from "@/lib/email/templates";
import { appUrl } from "@/lib/env";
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

  const { data: row, error } = await admin.from("subscriptions").select("stripe_subscription_id, stripe_livemode, current_period_end").eq("studio_id", studioId).maybeSingle();
  if (error) throw error;
  if (!row) { console.error(`subscription ${sub.id}: no studio ${studioId}`); return; }
  if (row.stripe_livemode && !sub.livemode) return; // test money never counts for a studio that paid for real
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
  if (answer !== "reopened" && answer !== "still_closed") return;
  const { data: studio } = await admin.from("studios").select("slug, name").eq("id", studioId).maybeSingle();
  if (!studio) return;
  if (answer === "reopened") return revalidateStudioHosts(studioId, studio.slug, admin);
  // Paid, yet still closed. Told once: only when this sync moved the date.
  if (until * 1000 > Date.parse(row.current_period_end ?? "1970-01-01") && closesOn(new Date(until * 1000)) > new Date()) {
    const t = fr.billing.stuck;
    await tellPlatform(`billing-stuck:${studioId}:${until}`, {
      heading: t.title, subject: t.title, intro: fill(t.text, { studio: studio.name }), cta: t.cta, url: `${appUrl()}/admin/studios/${studio.slug}`, outro: t.outro,
    });
  }
}

async function tellPlatform(idempotencyKey: string, content: Parameters<typeof renderLinkEmail>[0]) {
  const to = process.env.PLATFORM_EMAIL_ALERT;
  return to ? deliver({ fromName: fr.app.name, to, idempotencyKey, content: renderLinkEmail(content) }) : "skipped";
}

/** Two tabs, two subscriptions: the first stays. Told before cancelling, since what the second charged is refunded by hand. */
async function cancelSecond(admin: AdminClient, stripe: Stripe, studioId: string, extra: string, kept: string) {
  const { data: studio } = await admin.from("studios").select("name").eq("id", studioId).maybeSingle();
  const t = fr.billing.double;
  console.error(`second subscription ${extra} for studio ${studioId}, kept ${kept}`);
  const told = await tellPlatform(`billing-double:${extra}`, {
    heading: t.title, subject: t.title, intro: fill(t.text, { studio: studio?.name ?? studioId, extra, kept }), cta: t.cta,
    url: `https://dashboard.stripe.com/${stripeMode() === "live" ? "" : "test/"}subscriptions/${extra}`, outro: t.outro,
  });
  // Nobody knows there may be money to give back: keep it, and let Stripe send the event again.
  if (told !== "sent") throw new Error("second_subscription_alert_not_sent");
  await stripe.subscriptions.cancel(extra);
}

/** Asks Stripe again about the studio's card, for the tick and the way back from Stripe. */
export async function refreshCard(admin: AdminClient, studioId: string): Promise<void> {
  const { data, error } = await admin.from("subscriptions").select("stripe_subscription_id, stripe_livemode").eq("studio_id", studioId).maybeSingle();
  if (error) throw error;
  if (data?.stripe_subscription_id && data.stripe_livemode === (stripeMode() === "live")) await syncSubscription(admin, data.stripe_subscription_id);
}

/** Before the admin records a payment or changes the price: the payment page the owner may have open is closed, so it can't
 *  charge the old price or the same month twice. Already paid there: that is copied first, and the database then refuses. */
export async function closeCheckout(admin: AdminClient, studioId: string): Promise<void> {
  const { data, error } = await admin.from("subscriptions").select("stripe_checkout_id").eq("studio_id", studioId).maybeSingle();
  if (error) throw error;
  const id = data?.stripe_checkout_id;
  if (!id?.startsWith(`cs_${stripeMode()}_`)) return;
  const { sessions } = stripeClient().checkout;
  let session = await sessions.retrieve(id);
  if (session.status === "open") {
    try {
      await sessions.expire(id);
    } catch (e) {
      session = await sessions.retrieve(id); // paid, or run out, in between
      if (session.status === "open") throw e;
    }
  }
  if (session.status === "complete" && session.subscription) await syncSubscription(admin, idOf(session.subscription));
}

const CHECKOUT_MS = 3600_000;
const pageUrl = (slug: string) => `${appUrl()}/d/${slug}/abonnement`;

/** Where the owner goes to start paying by card: Stripe's page, or ours when a card already pays. */
export async function openCheckout(admin: AdminClient, s: { studioId: string; slug: string; name: string; email: string | null }): Promise<string> {
  const stripe = stripeClient();
  const read = async () => {
    const { data, error } = await admin.from("subscriptions").select(`${BILLING_COLUMNS}, stripe_checkout_id`).eq("studio_id", s.studioId).maybeSingle();
    if (error) throw error;
    return data;
  };
  const { data: studio, error } = await admin.from("studios").select("currency").eq("id", s.studioId).maybeSingle();
  if (error) throw error;
  let row = await read();
  if (studio?.currency !== "EUR" || !row?.price_minor) throw new Error("not_for_card");
  if (row.stripe_livemode && stripeMode() === "test") throw new Error("live_customer_exists");
  if (toBilling(row).card) return pageUrl(s.slug);

  const old = row.stripe_checkout_id;
  if (old?.startsWith(`cs_${stripeMode()}_`)) {
    const session = await stripe.checkout.sessions.retrieve(old);
    if (session.status === "open") await stripe.checkout.sessions.expire(old);
    if (session.status === "complete" && session.subscription) {
      await syncSubscription(admin, idOf(session.subscription));
      row = await read();
      if (toBilling(row).card) return pageUrl(s.slug);
    }
  }
  if (!row?.price_minor) throw new Error("not_for_card");

  const now = new Date();
  const { customer } = toBilling(row);
  const start = row.current_period_end ? trialEnd(new Date(row.current_period_end), now) : undefined;
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    allowed_payment_method_types: ["card"],
    adaptive_pricing: { enabled: false },
    line_items: [{
      quantity: 1,
      price_data: {
        currency: "eur", unit_amount: row.price_minor, recurring: { interval: "month" },
        product_data: { name: fill(fr.billing.card.product, { studio: s.name }) },
      },
    }],
    ...(customer ? { customer } : { customer_email: s.email ?? undefined }),
    subscription_data: { metadata: { studio_id: s.studioId }, ...(start ? { trial_end: start } : {}) },
    locale: "fr",
    // Short, so nobody pays an old price or a month recorded by hand meanwhile.
    expires_at: Math.floor((now.getTime() + CHECKOUT_MS) / 1000),
    success_url: `${pageUrl(s.slug)}/retour?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: pageUrl(s.slug),
  });
  // Two tabs: only one checkout is remembered, the other is closed.
  const claim = admin.from("subscriptions").update({ stripe_checkout_id: session.id }).eq("studio_id", s.studioId);
  const { data: claimed, error: claimError } = await (old ? claim.eq("stripe_checkout_id", old) : claim.is("stripe_checkout_id", null)).select("studio_id");
  if (claimError || !claimed?.length || !session.url) {
    await stripe.checkout.sessions.expire(session.id);
    throw claimError ?? new Error("checkout_raced");
  }
  return session.url;
}

/** Stripe's page to change the card or cancel. */
export async function openPortal(customer: string, slug: string): Promise<string> {
  const { url } = await stripeClient().billingPortal.sessions.create({ customer, locale: "fr", return_url: `${pageUrl(slug)}/retour` });
  return url;
}

/** The owner is back from Stripe: copy what changed now, the webhook may be late (or absent, on localhost). */
export async function syncReturn(admin: AdminClient, studioId: string, sessionId: string | null): Promise<void> {
  if (!sessionId) return refreshCard(admin, studioId);
  const { data, error } = await admin.from("subscriptions").select("stripe_checkout_id").eq("studio_id", studioId).maybeSingle();
  if (error) throw error;
  if (data?.stripe_checkout_id !== sessionId) return;
  const session = await stripeClient().checkout.sessions.retrieve(sessionId);
  if (session.status === "complete" && session.subscription) await syncSubscription(admin, idOf(session.subscription));
}
