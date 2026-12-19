import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { EmailKind, RenderedEmail } from "@/lib/email/templates";

export type SendResult = "sent" | "duplicate" | "skipped" | "failed";

/** Sends one email. Booking emails go out at most once (email_log unique on booking + kind); emails with
 *  no booking (lookup codes) are not deduplicated. Never throws: an email problem must not undo a booking.
 *  Without RESEND_API_KEY (local dev) it only logs. */
export async function sendBookingEmail(args: {
  studioId: string; bookingId: string | null; kind: EmailKind | "lookup_code" | "studio_digest" | "refund_alert" | "refund_alert_admin"; to: string;
  replyTo?: string | null; fromName: string; content: RenderedEmail; idempotencyKey?: string;
}): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) {
    console.info(`email skipped (no RESEND_API_KEY/EMAIL_FROM): ${args.kind} for ${args.bookingId ?? "no booking"}`);
    return "skipped";
  }
  let admin: ReturnType<typeof createAdminClient> | null = null;
  let logId: string | null = null;
  try {
    admin = createAdminClient();
    const { data: log, error } = await admin
      .from("email_log")
      .insert({ studio_id: args.studioId, booking_id: args.bookingId, kind: args.kind, to_email: args.to })
      .select("id").single();
    if (error?.code === "23505") return "duplicate";
    if (error || !log) throw error ?? new Error("email_log insert failed");
    logId = log.id;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`, "Content-Type": "application/json",
        "Idempotency-Key": args.idempotencyKey ?? `${args.bookingId}:${args.kind}`,
      },
      body: JSON.stringify({
        from: `${args.fromName.replace(/[<>"]/g, "")} <${from}>`, to: [args.to],
        reply_to: args.replyTo || undefined,
        subject: args.content.subject, html: args.content.html, text: args.content.text,
      }),
    });
    if (!res.ok) {
      // Free the log row so a later retry can send.
      await admin.from("email_log").delete().eq("id", log.id);
      console.error(`email ${args.kind} failed: ${res.status} ${await res.text()}`);
      return "failed";
    }
    const body = (await res.json()) as { id?: string };
    if (body.id) await admin.from("email_log").update({ resend_id: body.id }).eq("id", log.id);
    return "sent";
  } catch (e) {
    console.error(`email ${args.kind} failed`, e);
    // Free the log row (network error, timeout...) so a later retry can send.
    if (admin && logId) await admin.from("email_log").delete().eq("id", logId).then(undefined, () => {});
    return "failed";
  }
}
