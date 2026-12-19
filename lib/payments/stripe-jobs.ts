import "server-only";
import type Stripe from "stripe";
import { z } from "zod";
import type { AdminClient } from "@/lib/booking-email";
import type { Enums } from "@/lib/database.types";
import { settleCheckout } from "@/lib/payments/settle";
import { sendRefund } from "@/lib/payments/stripe";
import { stripeClient, stripeMode } from "@/lib/payments/stripe-client";
import { createAdminClient } from "@/lib/supabase/admin";

// The Stripe jobs of /api/cron/tick, and the refund half of the webhook. The database holds what should
// happen (a checkout to close, a refund to send); these make it so and can run again at any time.

const BATCH = 50;
const HOUR = 3600_000;
/** A checkout Stripe won't answer for (the studio disconnected) is given up after this long. */
const CHECKOUT_GIVE_UP_MS = 72 * HOUR;
/** Minutes after the refund was asked for at which each try may run; past the last one, staff take over. */
const REFUND_TRIES_MIN = [0, 5, 30, 180, 720];

type RefundState = Enums<"refund_status">;
const message = (e: unknown) => (e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e)).slice(0, 500);

/** Connected accounts of the key's mode, by studio. Null when there is nothing to do: no key, or no account. */
async function accountsOfMode(admin: AdminClient): Promise<Map<string, string> | null> {
  const { data, error } = await admin.from("payment_accounts").select("studio_id, stripe_account_id")
    .eq("provider", "stripe").eq("stripe_livemode", stripeMode() === "live").not("stripe_account_id", "is", null);
  if (error) throw error;
  if (!data?.length) return null;
  return new Map(data.map((a) => [a.studio_id, a.stripe_account_id!]));
}

/** Settles checkouts whose webhook never came, and closes the ones whose hold is over so nobody can still pay. */
export async function runCheckouts(now: Date, admin?: AdminClient, stripe?: Stripe): Promise<number> {
  if (!stripeMode()) return 0;
  const db = admin ?? createAdminClient();
  const accounts = await accountsOfMode(db);
  if (!accounts) return 0;
  const { data: payments, error } = await db.from("payments").select("id, studio_id, booking_id, provider_ref, created_at")
    .eq("provider", "stripe").is("checkout_closed_at", null).in("studio_id", [...accounts.keys()])
    .order("created_at").limit(BATCH);
  if (error) throw error;
  if (!payments?.length) return 0;
  const { data: bookings, error: bookingsError } = await db.from("bookings").select("id, status, hold_expires_at")
    .in("id", payments.map((p) => p.booking_id));
  if (bookingsError) throw bookingsError;
  const bookingOf = new Map((bookings ?? []).map((b) => [b.id, b]));
  const api = stripe ?? stripeClient();

  const close = async (id: string) => {
    const { error: stampError } = await db.from("payments").update({ checkout_closed_at: now.toISOString() })
      .eq("id", id).is("checkout_closed_at", null);
    if (stampError) throw stampError;
  };
  let done = 0;
  for (const p of payments) {
    const stripeAccount = accounts.get(p.studio_id)!;
    try {
      const session = await api.checkout.sessions.retrieve(p.provider_ref, {}, { stripeAccount });
      if (session.payment_status === "paid") {
        await settleCheckout(db, session, stripeAccount);
        done++;
        continue;
      }
      if (session.status === "open") {
        const b = bookingOf.get(p.booking_id);
        if (b?.status === "hold" && b.hold_expires_at && new Date(b.hold_expires_at) > now) continue;
        // Refused when the guest has just paid: the next tick then finds the session paid and settles it.
        await api.checkout.sessions.expire(p.provider_ref, {}, { stripeAccount });
      }
      await close(p.id);
      done++;
    } catch (e) {
      console.error(`tick checkout ${p.id} failed`, e);
      if (now.getTime() - new Date(p.created_at).getTime() > CHECKOUT_GIVE_UP_MS) {
        console.error(`tick checkout ${p.id}: given up`);
        await close(p.id).catch((err) => console.error(`tick checkout stamp ${p.id}`, err));
      }
    }
  }
  return done;
}

/** Pure: Stripe's refund status in our terms. */
export function refundStatus(s: string | null): "succeeded" | "processing" | "failed" {
  if (s === "succeeded") return "succeeded";
  return s === "pending" || s === "requires_action" ? "processing" : "failed";
}

/** Writes Stripe's answer, unless the row moved on since it was read (the webhook and the tick can meet here). */
async function saveRefund(admin: AdminClient, id: string, from: RefundState, refund: Stripe.Refund, now: Date) {
  const status = refundStatus(refund.status);
  const { error } = await admin.from("refunds").update({
    status, provider_refund_id: refund.id,
    handled_at: status === "succeeded" ? now.toISOString() : null,
    last_error: status === "failed" ? refund.failure_reason ?? refund.status ?? "failed" : null,
  }).eq("id", id).eq("status", from);
  if (error) throw error;
}

/** Sends pending refunds to the guests' cards and asks again about the ones Stripe has been holding for a day. */
export async function runRefunds(now: Date, admin?: AdminClient, stripe?: Stripe): Promise<number> {
  if (!stripeMode()) return 0;
  const db = admin ?? createAdminClient();
  const accounts = await accountsOfMode(db);
  if (!accounts) return 0;
  const columns = "id, studio_id, payment_id, amount_minor, status, attempts, provider_refund_id, created_at";
  const studios = [...accounts.keys()];
  const [waiting, stuck] = await Promise.all([
    db.from("refunds").select(columns).eq("status", "pending").gt("amount_minor", 0).in("studio_id", studios)
      .order("created_at").limit(BATCH),
    db.from("refunds").select(columns).eq("status", "processing").in("studio_id", studios)
      .lt("created_at", new Date(now.getTime() - 24 * HOUR).toISOString()).order("created_at").limit(BATCH),
  ]);
  if (waiting.error || stuck.error) throw waiting.error ?? stuck.error;
  const rows = [...(waiting.data ?? []), ...(stuck.data ?? [])];
  if (!rows.length) return 0;
  const { data: payments, error } = await db.from("payments").select("id, provider_payment_id")
    .eq("provider", "stripe").in("id", rows.map((r) => r.payment_id));
  if (error) throw error;
  const intentOf = new Map((payments ?? []).map((p) => [p.id, p.provider_payment_id]));
  const api = stripe ?? stripeClient();

  let done = 0;
  for (const r of rows) {
    if (!intentOf.has(r.payment_id)) continue; // not a card payment
    const stripeAccount = accounts.get(r.studio_id)!;
    try {
      if (r.status === "processing") {
        if (!r.provider_refund_id) throw new Error("provider_refund_id_missing");
        await saveRefund(db, r.id, "processing", await api.refunds.retrieve(r.provider_refund_id, {}, { stripeAccount }), now);
      } else {
        const waited = now.getTime() - new Date(r.created_at).getTime();
        if (waited < (REFUND_TRIES_MIN[r.attempts] ?? 0) * 60_000) continue;
        const refund = await sendRefund(api, {
          stripeAccount, paymentIntent: intentOf.get(r.payment_id) ?? null,
          amountMinor: r.amount_minor, refundId: r.id, attempts: r.attempts,
        });
        await saveRefund(db, r.id, "pending", refund, now);
      }
      done++;
    } catch (e) {
      console.error(`tick refund ${r.id} failed`, e);
      if (r.status !== "pending") continue;
      const attempts = r.attempts + 1;
      const { error: saveError } = await db.from("refunds").update({
        attempts, last_error: message(e), ...(attempts >= REFUND_TRIES_MIN.length ? { status: "failed" as const } : {}),
      }).eq("id", r.id).eq("status", "pending");
      if (saveError) console.error(`tick refund stamp ${r.id}`, saveError);
    }
  }
  return done;
}

/** refund.updated / refund.failed from the webhook. Refunds the studio made in its own Stripe dashboard carry no
 *  refund_id and are none of ours. Events can arrive late, so an older status never replaces a newer one. */
export async function applyRefundUpdate(admin: AdminClient, refund: Stripe.Refund, stripeAccountId: string): Promise<void> {
  const id = z.uuid().safeParse(refund.metadata?.refund_id);
  if (!id.success) return;
  const { data: row, error } = await admin.from("refunds").select("id, studio_id, status, provider_refund_id").eq("id", id.data).maybeSingle();
  if (error) throw error;
  if (!row) return;
  const { data: account, error: accountError } = await admin.from("payment_accounts").select("stripe_account_id")
    .eq("studio_id", row.studio_id).eq("provider", "stripe").maybeSingle();
  if (accountError) throw accountError;
  if (account?.stripe_account_id !== stripeAccountId) return;

  // `failed` without a Stripe id: we gave up on sending it, yet Stripe did get it. Heal it before staff pay twice.
  const open = row.status === "pending" || row.status === "processing" || (row.status === "failed" && !row.provider_refund_id);
  const next = refundStatus(refund.status);
  const allowed = next === "failed" ? open || row.status === "succeeded" : open;
  if (!allowed || next === row.status) return;
  await saveRefund(admin, row.id, row.status, refund, new Date());
}
