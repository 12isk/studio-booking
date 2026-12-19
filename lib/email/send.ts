import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured, postEmail } from "@/lib/email/deliver";
import type { EmailKind, RenderedEmail } from "@/lib/email/templates";

export type SendResult = "sent" | "duplicate" | "skipped" | "failed";

/** Sends one studio email and logs it. Booking emails go out at most once (email_log unique on booking + kind);
 *  emails with no booking (lookup codes) are not deduplicated. Never throws: an email problem must not undo a
 *  booking. Without RESEND_API_KEY (local dev) it only logs. */
export async function sendBookingEmail(args: {
  studioId: string; bookingId: string | null; kind: EmailKind | "lookup_code" | "studio_digest" | "refund_alert" | "refund_alert_admin"; to: string;
  replyTo?: string | null; fromName: string; content: RenderedEmail; idempotencyKey?: string;
}): Promise<SendResult> {
  if (!emailConfigured()) {
    console.info(`email skipped (no RESEND_API_KEY/EMAIL_FROM): ${args.kind} for ${args.bookingId ?? "no booking"}`);
    return "skipped";
  }
  try {
    const admin = createAdminClient();
    const { data: log, error } = await admin
      .from("email_log")
      .insert({ studio_id: args.studioId, booking_id: args.bookingId, kind: args.kind, to_email: args.to })
      .select("id").single();
    if (error?.code === "23505") return "duplicate";
    if (error || !log) throw error ?? new Error("email_log insert failed");

    const posted = await postEmail({
      fromName: args.fromName, to: args.to, replyTo: args.replyTo, content: args.content,
      idempotencyKey: args.idempotencyKey ?? `${args.bookingId}:${args.kind}`,
    });
    if (posted.result !== "sent") {
      // Free the log row so a later retry can send.
      console.error(`email ${args.kind} not sent for ${args.bookingId ?? "no booking"}`);
      await admin.from("email_log").delete().eq("id", log.id).then(undefined, () => {});
      return "failed";
    }
    if (posted.id) await admin.from("email_log").update({ resend_id: posted.id }).eq("id", log.id).then(undefined, () => {});
    return "sent";
  } catch (e) {
    console.error(`email ${args.kind} failed`, e);
    return "failed";
  }
}
