import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AdminClient } from "@/lib/booking-email";
import { stripeClient, stripeMode } from "@/lib/payments/stripe-client";
import { settleCheckout } from "@/lib/payments/settle";
import { applyRefundUpdate } from "@/lib/payments/stripe-jobs";
import { refreshStripeAccount } from "@/lib/payments/stripe-account";

// Events from connected accounts. A failure answers 500 so Stripe sends the event again; every handler is idempotent.

type Handler = (admin: AdminClient, event: Stripe.Event, account: string) => Promise<unknown>;
const onAccount: Handler = (admin, _event, account) => refreshStripeAccount(account, admin);
const onRefund: Handler = (admin, event, account) => applyRefundUpdate(admin, event.data.object as Stripe.Refund, account);
const HANDLERS: Partial<Record<Stripe.Event["type"], Handler>> = {
  "checkout.session.completed": (admin, event, account) =>
    settleCheckout(admin, event.data.object as Stripe.Checkout.Session, account),
  "refund.updated": onRefund,
  "refund.failed": onRefund,
  "account.updated": onAccount,
  "account.application.deauthorized": onAccount,
};

export async function POST(request: Request) {
  const payload = await request.text(); // the signature covers the raw body
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const mode = stripeMode();
  if (!secret || !mode) return NextResponse.json({ error: "not_configured" }, { status: 503 });

  let event: Stripe.Event;
  try {
    event = stripeClient().webhooks.constructEvent(payload, request.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return NextResponse.json({ error: "bad_signature" }, { status: 400 });
  }
  // A live Connect endpoint also receives test events.
  const handler = HANDLERS[event.type];
  if (event.livemode !== (mode === "live") || !handler || !event.account) return NextResponse.json({ ignored: true });

  const admin = createAdminClient();
  // Ids only: the full event holds guest details.
  const objectId = (event.data.object as { id?: string }).id ?? null;
  const { error } = await admin.from("webhook_events").insert({
    provider: "stripe", event_id: event.id, payload: { id: event.id, type: event.type, account: event.account, object_id: objectId },
  });
  if (error?.code === "23505") {
    const { data: seen } = await admin.from("webhook_events").select("processed_at")
      .eq("provider", "stripe").eq("event_id", event.id).maybeSingle();
    if (seen?.processed_at) return NextResponse.json({ duplicate: true });
  } else if (error) {
    console.error("stripe webhook log", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }

  const mark = (values: { processed_at?: string; error: string | null }) =>
    admin.from("webhook_events").update(values).eq("provider", "stripe").eq("event_id", event.id);
  try {
    await handler(admin, event, event.account);
  } catch (e) {
    console.error(`stripe webhook ${event.type} ${event.id}`, e);
    await mark({ error: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e) });
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  await mark({ processed_at: new Date().toISOString(), error: null });
  return NextResponse.json({ ok: true });
}
