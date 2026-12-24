import "server-only";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import type { AdminClient } from "@/lib/booking-email";
import { stripeClient, stripeMode } from "@/lib/payments/stripe-client";
import { createAdminClient } from "@/lib/supabase/admin";

export type StripeHandler = (admin: AdminClient, event: Stripe.Event) => Promise<unknown>;

/** What both Stripe webhooks share: signature, live or test, log, duplicates.
 *  A failure answers 500 so Stripe sends the event again; every handler is idempotent. */
export async function receiveStripe(request: Request, o: {
  secret: string | undefined; accepts: (event: Stripe.Event) => boolean; handlers: Partial<Record<Stripe.Event["type"], StripeHandler>>;
}): Promise<Response> {
  const payload = await request.text(); // the signature covers the raw body
  const mode = stripeMode();
  if (!o.secret || !mode) return NextResponse.json({ error: "not_configured" }, { status: 503 });

  let event: Stripe.Event;
  try {
    event = stripeClient().webhooks.constructEvent(payload, request.headers.get("stripe-signature") ?? "", o.secret);
  } catch {
    return NextResponse.json({ error: "bad_signature" }, { status: 400 });
  }
  // A live Connect endpoint also receives test events.
  const handler = o.handlers[event.type];
  if (event.livemode !== (mode === "live") || !handler || !o.accepts(event)) return NextResponse.json({ ignored: true });

  const admin = createAdminClient();
  // Ids only: the full event holds guest details.
  const objectId = (event.data.object as { id?: string }).id ?? null;
  const { error } = await admin.from("webhook_events").insert({
    provider: "stripe", event_id: event.id, payload: { id: event.id, type: event.type, account: event.account ?? null, object_id: objectId },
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
    await handler(admin, event);
  } catch (e) {
    console.error(`stripe webhook ${event.type} ${event.id}`, e);
    await mark({ error: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e) });
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  await mark({ processed_at: new Date().toISOString(), error: null });
  return NextResponse.json({ ok: true });
}
