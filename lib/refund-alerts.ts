import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AdminClient } from "@/lib/booking-email";
import { renderRefundAlertEmail } from "@/lib/email/templates";
import { sendBookingEmail } from "@/lib/email/send";
import { appUrl } from "@/lib/env";
import { formatMoney, type Currency } from "@/lib/money";

const HOUR = 3600_000;
const STUDIO_AFTER_MS = 48 * HOUR;
const ADMIN_AFTER_MS = 7 * 24 * HOUR;
/** High on purpose: rows that can't be mailed (no address) stay in the list and mustn't hide newer ones. */
const LIMIT = 500;

/** Pure: who to tell about a refund staff still have to make: the studio after 48 h, the platform after 7 days. */
export function alertsDue(r: { createdAt: Date; studioAlerted: boolean; adminAlerted: boolean }, now: Date) {
  const age = now.getTime() - r.createdAt.getTime();
  return { studio: !r.studioAlerted && age >= STUDIO_AFTER_MS, admin: !r.adminAlerted && age >= ADMIN_AFTER_MS };
}

/** Reminds studios of refunds they still owe, one email per studio, then tells the platform about the oldest. */
export async function runRefundAlerts(now: Date, admin: AdminClient = createAdminClient()): Promise<number> {
  const { data, error } = await admin.from("refunds")
    .select("id, studio_id, booking_id, amount_minor, created_at, studio_alerted_at, admin_alerted_at")
    .in("status", ["manual_required", "failed"]).gt("amount_minor", 0)
    .lte("created_at", new Date(now.getTime() - STUDIO_AFTER_MS).toISOString())
    .or("studio_alerted_at.is.null,admin_alerted_at.is.null")
    .order("created_at").limit(LIMIT);
  if (error) throw error;
  const rows = (data ?? []).map((r) => ({
    ...r, due: alertsDue({
      createdAt: new Date(r.created_at), studioAlerted: r.studio_alerted_at !== null, adminAlerted: r.admin_alerted_at !== null,
    }, now),
  })).filter((r) => r.due.studio || r.due.admin);
  if (!rows.length) return 0;

  const [{ data: studios, error: studiosError }, { data: bookings, error: bookingsError }] = await Promise.all([
    admin.from("studios").select("id, slug, name, locale, currency, contact_email").in("id", [...new Set(rows.map((r) => r.studio_id))]),
    admin.from("bookings").select("id, reference, guest_name").in("id", [...new Set(rows.map((r) => r.booking_id))]),
  ]);
  if (studiosError || bookingsError) throw studiosError ?? bookingsError;
  const bookingOf = new Map((bookings ?? []).map((b) => [b.id, b]));
  const platform = process.env.PLATFORM_ALERT_EMAIL;

  let sent = 0;
  for (const s of studios ?? []) {
    for (const audience of ["studio", "admin"] as const) {
      const to = audience === "studio" ? s.contact_email : platform;
      const list = rows.filter((r) => r.studio_id === s.id && r.due[audience]);
      if (!to || !list.length) continue;
      const locale = audience === "studio" && s.locale === "en" ? "en" : "fr";
      const result = await sendBookingEmail({
        studioId: s.id, bookingId: null, kind: audience === "studio" ? "refund_alert" : "refund_alert_admin", to, fromName: s.name,
        idempotencyKey: `refund-alert:${audience}:${s.id}:${now.toISOString().slice(0, 10)}:${list.length}:${list[list.length - 1].id}`,
        content: renderRefundAlertEmail({
          audience, studioName: s.name, dashboardUrl: `${appUrl()}/d/${s.slug}/remboursements`,
          rows: list.map((r) => ({
            reference: bookingOf.get(r.booking_id)?.reference ?? "", amount: formatMoney(r.amount_minor, s.currency as Currency, locale),
            // The platform needs no guest details to chase a studio.
            guest: audience === "studio" ? bookingOf.get(r.booking_id)?.guest_name ?? null : null,
          })),
        }, locale),
      });
      if (result !== "sent") continue; // failed, or no mail set up here: try again on the next tick
      sent++;
      const stamp = now.toISOString();
      const { error: stampError } = await admin.from("refunds")
        .update(audience === "studio" ? { studio_alerted_at: stamp } : { admin_alerted_at: stamp }).in("id", list.map((r) => r.id));
      if (stampError) console.error(`refund alert stamp ${s.id}`, stampError);
    }
  }
  return sent;
}
