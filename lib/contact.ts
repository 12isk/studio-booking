import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { AdminClient } from "@/lib/booking-email";
import { postEmail } from "@/lib/email/deliver";
import { renderContactEmail } from "@/lib/email/templates";
import { fr } from "@/lib/i18n/fr";
import { createAdminClient } from "@/lib/supabase/admin";

/** Per 24 hours, all visitors together: bookings share the same email quota. */
export const DAILY_CAP = 30;

const line = (max: number) => z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.string().max(max));
const Input = z.object({
  studio: line(120).pipe(z.string().min(1)), city: line(120).pipe(z.string().min(1)),
  email: z.string().trim().pipe(z.email().max(200)), phone: line(40), message: z.string().trim().max(2000),
});

export type ContactFields = Record<"studio" | "city" | "email" | "phone" | "message", string>;
export type ContactResult = "sent" | "invalid" | "too_many" | "failed";

/** Emails a landing page request to the platform. `website` is a field people can't see: only bots fill it in. */
export async function sendContactRequest(
  typed: ContactFields & { website: string }, admin?: AdminClient,
): Promise<ContactResult> {
  if (typed.website) return "sent";
  const input = Input.safeParse(typed);
  if (!input.success) return "invalid";
  const to = process.env.PLATFORM_EMAIL_ALERT;
  if (!to) { console.error("contact form: PLATFORM_EMAIL_ALERT is not set"); return "failed"; }

  const db = admin ?? createAdminClient();
  const now = Date.now();
  const { count, error } = await db.from("contact_requests").select("id", { count: "exact", head: true })
    .gte("created_at", new Date(now - 24 * 3600_000).toISOString());
  if (error || count === null) { console.error("contact form count", error?.message); return "failed"; }
  if (count >= DAILY_CAP) return "too_many";
  const { error: insertError } = await db.from("contact_requests").insert({});
  if (insertError) { console.error("contact form insert", insertError.message); return "failed"; }

  const key = createHash("sha256").update(JSON.stringify(input.data)).digest("hex");
  const posted = await postEmail({
    fromName: fr.app.name, to, replyTo: input.data.email, content: renderContactEmail(input.data), idempotencyKey: `contact:${key}`,
  });
  return posted.result === "sent" ? "sent" : "failed";
}

/** The WhatsApp link (NEXT_PUBLIC_CONTACT_WHATSAPP), or null when the number is missing or wrong. */
export function whatsappLink(number: string | undefined, message: string): string | null {
  const digits = (number ?? "").replace(/\D/g, "").replace(/^00/, "");
  return /^\d{8,15}$/.test(digits) ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : null;
}
