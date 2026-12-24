import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { bookingEmailContext, type AdminClient } from "@/lib/booking-email";
import { renderEmail, renderStudioDigestEmail, type DigestRow } from "@/lib/email/templates";
import { sendBookingEmail } from "@/lib/email/send";
import { addDays, clock, dayLabel } from "@/lib/format";
import { localToUtc, parseRange, toRange } from "@/lib/time";
import { afterSend, digestTarget, reminderDue } from "@/lib/tick";
import { runCheckouts, runRefunds } from "@/lib/payments/stripe-jobs";
import { runAccountChecks } from "@/lib/payments/stripe-account";
import { runSetupReminders } from "@/lib/onboarding-reminders";
import { runRefundAlerts } from "@/lib/refund-alerts";
import { runBilling } from "@/lib/billing-jobs";
import { refreshCard } from "@/lib/payments/stripe-billing";
import { appUrl } from "@/lib/env";
import type { Locale } from "@/lib/i18n";

// The jobs /api/cron/tick runs. Each one is idempotent: a "done" column is stamped after the send
// (unless the send failed, so the next tick retries), and booking emails are deduped by email_log.

const BATCH = 50;
type StudioLite = { id: string; name: string; timezone: string };

/** Logs a failed write: a lost stamp means a resend (deduped by email_log when Resend is set) on the next tick. */
function logError(what: string, error: unknown) {
  if (error) console.error(`tick ${what} failed`, error);
}

function studioCache(admin: AdminClient) {
  const seen = new Map<string, StudioLite | null>();
  return async (id: string) => {
    if (!seen.has(id)) {
      const { data } = await admin.from("studios").select("id, name, timezone").eq("id", id).single();
      seen.set(id, data ?? null);
    }
    return seen.get(id) ?? null;
  };
}

/** 24 h and 2 h reminders to guests of confirmed bookings. */
export async function runReminders(now: Date, admin: AdminClient = createAdminClient()):
  Promise<{ reminders24: number; reminders2: number }> {
  const { data, error } = await admin.rpc("due_reminder_candidates", { p_now: now.toISOString(), p_limit: BATCH });
  if (error) throw error;
  const studioOf = studioCache(admin);
  let reminders24 = 0;
  let reminders2 = 0;
  for (const row of data ?? []) {
    const due = reminderDue({
      start: parseRange(row.during).start, createdAt: new Date(row.created_at),
      confirmedAt: row.confirmed_at ? new Date(row.confirmed_at) : null,
      sent24: row.reminder_sent_at !== null, sent2: row.reminder_2h_sent_at !== null,
    }, now);
    if (!due.send && !due.stamp24 && !due.stamp2) continue;
    if (due.send) {
      const studio = await studioOf(row.studio_id);
      const mail = studio ? await bookingEmailContext(admin, studio, row.id) : null;
      if (mail?.to) {
        const result = await sendBookingEmail({
          studioId: row.studio_id, bookingId: row.id, kind: due.send, to: mail.to, replyTo: mail.replyTo,
          fromName: mail.fromName, content: renderEmail(due.send, mail.data, mail.locale),
        });
        if (result === "failed") continue;
        if (due.send === "booking_reminder") reminders24++; else reminders2++;
      }
    }
    const stamp = now.toISOString();
    const { error: stampError } = await admin.from("bookings").update({
      ...(due.stamp24 ? { reminder_sent_at: stamp } : {}),
      ...(due.stamp2 ? { reminder_2h_sent_at: stamp } : {}),
    }).eq("id", row.id);
    logError(`reminder stamp ${row.id}`, stampError);
  }
  return { reminders24, reminders2 };
}

/** Tells guests their request expired (expire_requests() declines it in SQL with no email). Last 48 h only;
 *  a send that fails 3 times is given up. */
export async function runExpiredRequests(now: Date, admin: AdminClient = createAdminClient()): Promise<number> {
  const since = new Date(now.getTime() - 48 * 3600_000).toISOString();
  const { data, error } = await admin.from("bookings").select("id, studio_id, expiry_notify_attempts")
    .eq("status", "declined").eq("cancel_reason", "request_expired")
    .is("expiry_notified_at", null).not("guest_email", "is", null).gt("cancelled_at", since)
    .order("cancelled_at").limit(BATCH);
  if (error) throw error;
  const studioOf = studioCache(admin);
  let sent = 0;
  for (const row of data ?? []) {
    const studio = await studioOf(row.studio_id);
    const mail = studio ? await bookingEmailContext(admin, studio, row.id) : null;
    let outcome = { stamp: true, attempts: row.expiry_notify_attempts };
    if (mail?.to) {
      const { data: refund } = await admin.from("refunds").select("amount_minor")
        .eq("booking_id", row.id).eq("reason", "request_expired")
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      const result = await sendBookingEmail({
        studioId: row.studio_id, bookingId: row.id, kind: "request_expired", to: mail.to, replyTo: mail.replyTo,
        fromName: mail.fromName,
        content: renderEmail("request_expired", { ...mail.data, refundMinor: refund?.amount_minor ?? 0 }, mail.locale),
      });
      outcome = afterSend(result, row.expiry_notify_attempts);
      if (result === "failed" && outcome.stamp) console.warn(`tick request_expired ${row.id}: given up after ${outcome.attempts} tries`);
      if (result !== "failed") sent++;
    }
    const { error: stampError } = await admin.from("bookings").update({
      ...(outcome.attempts !== row.expiry_notify_attempts ? { expiry_notify_attempts: outcome.attempts } : {}),
      ...(outcome.stamp ? { expiry_notified_at: now.toISOString() } : {}),
    }).eq("id", row.id);
    logError(`request_expired stamp ${row.id}`, stampError);
  }
  return sent;
}

/** One evening email per live studio listing tomorrow's sessions (confirmed and requests). */
export async function runDigests(now: Date, admin: AdminClient = createAdminClient()): Promise<number> {
  // Oldest digest first, so studios already done today sort last and the 50-row cap reaches the others.
  const { data: studios, error } = await admin.from("studios")
    .select("id, slug, name, timezone, locale, contact_email, digest_sent_on")
    .not("went_live_at", "is", null).not("contact_email", "is", null)
    .order("digest_sent_on", { ascending: true, nullsFirst: true }).limit(BATCH);
  if (error) throw error;
  let sent = 0;
  for (const s of studios ?? []) {
    const target = digestTarget(now, s.timezone, s.digest_sent_on);
    if (!target || !s.contact_email) continue;
    // Claim the day first: two ticks at once can't both send (the digest has no email_log dedupe).
    const { data: claimed } = await admin.from("studios").update({ digest_sent_on: target.today })
      .eq("id", s.id).or(`digest_sent_on.is.null,digest_sent_on.lt.${target.today}`).select("id");
    if (!claimed?.length) continue;
    const giveBack = async () => {
      const { error: backError } = await admin.from("studios").update({ digest_sent_on: s.digest_sent_on }).eq("id", s.id);
      logError(`digest give-back ${s.id}`, backError);
    };

    const from = localToUtc(target.tomorrow, 0, s.timezone);
    const to = localToUtc(addDays(target.tomorrow, 1), 0, s.timezone);
    if (!from || !to) { await giveBack(); continue; }
    const { data: bookings, error: readError } = await admin.from("bookings")
      .select("during, status, guest_name, guest_phone, room_id")
      .eq("studio_id", s.id).in("status", ["confirmed", "pending_approval"]).overlaps("during", toRange(from, to));
    if (readError) {
      // Not an empty day: give it back so the next tick retries.
      logError(`digest read ${s.id}`, readError);
      await giveBack();
      continue;
    }
    const day = (bookings ?? [])
      .map((b) => ({ ...b, ...parseRange(b.during) }))
      .filter((b) => b.start >= from && b.start < to)
      .sort((a, b) => a.start.getTime() - b.start.getTime());
    if (day.length === 0) continue;

    const { data: rooms } = await admin.from("rooms").select("id, name").eq("studio_id", s.id);
    const roomName = new Map((rooms ?? []).map((r) => [r.id, r.name]));
    const locale: Locale = s.locale === "en" ? "en" : "fr";
    const rows: DigestRow[] = day.map((b) => ({
      time: `${clock(b.start, s.timezone)}–${clock(b.end, s.timezone)}`, room: roomName.get(b.room_id) ?? "",
      guest: b.guest_name, phone: b.guest_phone, pending: b.status === "pending_approval",
    }));
    const result = await sendBookingEmail({
      studioId: s.id, bookingId: null, kind: "studio_digest", to: s.contact_email, fromName: s.name,
      idempotencyKey: `digest:${s.id}:${target.today}`,
      content: renderStudioDigestEmail({
        studioName: s.name, dayLabel: dayLabel(target.tomorrow, locale, "long"), rows,
        dashboardUrl: `${appUrl()}/d/${s.slug}?view=day&date=${target.tomorrow}`,
      }, locale),
    });
    if (result === "failed") {
      // Give the day back so the next tick retries.
      await giveBack();
      continue;
    }
    sent++;
  }
  return sent;
}

export type TickResult = { reminders24: number; reminders2: number; expired: number; digests: number; setups: number; alerts: number; accounts: number; checkouts: number; refunds: number; billed: number; closed: number };

/** Runs every job; one failing job is logged and counts 0, the others still run.
 *  `only: "stripe"` skips the emails, so a local test never mails a live studio's guests. */
export async function runTick(now = new Date(), only?: "stripe"): Promise<TickResult> {
  const mails = only !== "stripe";
  const [rem, exp, dig, set, ale, acc, che, ref, bil] = await Promise.allSettled([
    mails ? runReminders(now) : { reminders24: 0, reminders2: 0 },
    mails ? runExpiredRequests(now) : 0,
    mails ? runDigests(now) : 0,
    mails ? runSetupReminders(now) : 0,
    mails ? runRefundAlerts(now) : 0,
    runAccountChecks(now),
    runCheckouts(now),
    runRefunds(now),
    mails ? runBilling(now, undefined, refreshCard) : { reminded: 0, closed: 0 },
  ]);
  const val = <T,>(r: PromiseSettledResult<T>, name: string, fallback: T): T => {
    if (r.status === "fulfilled") return r.value;
    console.error(`tick ${name} failed`, r.reason);
    return fallback;
  };
  const billing = val(bil, "billing", { reminded: 0, closed: 0 });
  const r = val(rem, "reminders", { reminders24: 0, reminders2: 0 });
  return {
    ...r, expired: val(exp, "expired", 0), digests: val(dig, "digests", 0), setups: val(set, "setup reminders", 0),
    alerts: val(ale, "refund alerts", 0), accounts: val(acc, "accounts", 0), checkouts: val(che, "checkouts", 0), refunds: val(ref, "refunds", 0),
    billed: billing.reminded, closed: billing.closed,
  };
}
