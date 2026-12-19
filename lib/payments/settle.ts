import "server-only";
import type Stripe from "stripe";
import { bookingEmailContext, type AdminClient } from "@/lib/booking-email";
import { renderEmail } from "@/lib/email/templates";
import { sendBookingEmail } from "@/lib/email/send";

export type SettleResult =
  | "confirmed" | "pending_approval" | "duplicate" | "refund_late_payment" | "refund_late_started" | "unpaid" | "unknown";

/** How long a failed confirmation email keeps the checkout open for the tick to retry. */
const EMAIL_RETRY_MS = 2 * 3600_000;

/** Turns a paid Checkout session into a confirmed booking (or a refund when it came too late) and emails the guest.
 *  The webhook, the guest's return page and the tick all call it, in any order and as often as they like:
 *  apply_payment_success() answers 'duplicate' after the first one and email_log drops repeated emails. */
export async function settleCheckout(
  admin: AdminClient, session: Stripe.Checkout.Session, stripeAccountId: string,
): Promise<SettleResult> {
  if (session.payment_status !== "paid") return "unpaid";

  const { data: payment, error } = await admin.from("payments").select("id, studio_id, booking_id, amount_minor, currency")
    .eq("provider", "stripe").eq("provider_ref", session.id).maybeSingle();
  if (error) throw error;
  if (!payment) return "unknown";
  const { data: account, error: accountError } = await admin.from("payment_accounts").select("stripe_account_id")
    .eq("studio_id", payment.studio_id).eq("provider", "stripe").maybeSingle();
  if (accountError) throw accountError;
  if (account?.stripe_account_id !== stripeAccountId) return "unknown";
  if (session.amount_total !== payment.amount_minor || session.currency?.toUpperCase() !== payment.currency) {
    throw new Error("amount_mismatch");
  }

  const intent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (!intent) throw new Error("payment_intent_missing"); // without it the deposit could never be refunded
  const { data: outcome, error: applyError } = await admin.rpc("apply_payment_success", {
    p_payment: payment.id, p_provider_payment_id: intent, p_method: "card", p_payer_phone: null,
  });
  if (applyError) throw applyError;

  const emailed = outcome === "refund_late_payment" || outcome === "refund_late_started"
    ? true : await emailGuest(admin, payment.studio_id, payment.booking_id);
  // A failed email leaves the checkout open: the next tick settles it again ('duplicate') and resends.
  if (emailed || Date.now() - session.created * 1000 > EMAIL_RETRY_MS) {
    const { error: stampError } = await admin.from("payments").update({ checkout_closed_at: new Date().toISOString() })
      .eq("id", payment.id).is("checkout_closed_at", null);
    if (stampError) console.error(`checkout stamp ${payment.id}`, stampError);
  }
  return outcome as SettleResult;
}

/** Sends the email for the booking's status now. False only when the send failed. */
async function emailGuest(admin: AdminClient, studioId: string, bookingId: string): Promise<boolean> {
  const [{ data: booking, error: bookingError }, { data: studio, error: studioError }] = await Promise.all([
    admin.from("bookings").select("status").eq("id", bookingId).single(),
    admin.from("studios").select("id, name, timezone").eq("id", studioId).single(),
  ]);
  if (bookingError) throw bookingError;
  if (studioError) throw studioError;
  const kind = booking.status === "confirmed" ? "booking_confirmed"
    : booking.status === "pending_approval" ? "request_received" : null;
  if (!kind) return true;
  const mail = await bookingEmailContext(admin, studio, bookingId);
  if (!mail?.to) return true;
  return await sendBookingEmail({
    studioId, bookingId, kind, to: mail.to, replyTo: mail.replyTo, fromName: mail.fromName,
    content: renderEmail(kind, mail.data, mail.locale),
  }) !== "failed";
}
