import "server-only";
import type { RenderedEmail } from "@/lib/email/templates";

export type Mail = { fromName: string; to: string; replyTo?: string | null; content: RenderedEmail; idempotencyKey: string };
type Posted = { result: "sent"; id: string | null } | { result: "skipped" | "failed" };

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

/** The raw Resend call. Never throws: an email problem must not undo what the email is about.
 *  Without RESEND_API_KEY (local dev) nothing is sent. */
export async function postEmail(m: Mail): Promise<Posted> {
  if (!emailConfigured()) return { result: "skipped" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json",
        "Idempotency-Key": m.idempotencyKey,
      },
      body: JSON.stringify({
        from: `${m.fromName.replace(/[<>"]/g, "")} <${process.env.EMAIL_FROM}>`, to: [m.to],
        reply_to: m.replyTo || undefined,
        subject: m.content.subject, html: m.content.html, text: m.content.text,
      }),
    });
    if (!res.ok) {
      console.error(`email failed: ${res.status} ${await res.text()}`);
      return { result: "failed" };
    }
    const body = (await res.json()) as { id?: string };
    return { result: "sent", id: body.id ?? null };
  } catch (e) {
    console.error("email failed", e);
    return { result: "failed" };
  }
}

/** Sends one email that belongs to no booking (sign-up links, staff invitations, setup reminders). */
export async function deliver(m: Mail): Promise<"sent" | "skipped" | "failed"> {
  return (await postEmail(m)).result;
}
