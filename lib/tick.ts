import { timingSafeEqual } from "node:crypto";
import { TZDate } from "@date-fns/tz";
import { addDays } from "@/lib/format";
import { localDateOf } from "@/lib/time";

// When the cron tick sends what. Pure, so the rules are tested without a database.

export type ReminderKind = "booking_reminder" | "booking_reminder_2h";

/** Lead time of each reminder, in minutes. */
export const REMINDER_LEADS = { booking_reminder: 24 * 60, booking_reminder_2h: 120 } as const;

const MIN = 60_000;
/** A 24 h reminder (« demain ») is only sent while at least this much is left; later it is dropped (tick outage). */
const LATEST_24H = 20 * 60 * MIN;

/** Which reminder to send now, and which "sent" columns to stamp (also for reminders skipped on purpose).
 *  A reminder is due from `lead` before the start, only if the booking was already confirmed at that moment
 *  (`confirmedAt`, else `createdAt` for bookings staff entered as confirmed): a request approved late has just
 *  had its confirmation email. The 24 h one is only sent from 24 h to 20 h before (it says « demain »); after
 *  that it is stamped without sending, and the 2 h one covers the session. */
export function reminderDue(
  b: { start: Date; createdAt: Date; confirmedAt: Date | null; sent24: boolean; sent2: boolean },
  now: Date,
): { send: ReminderKind | null; stamp24: boolean; stamp2: boolean } {
  const left = b.start.getTime() - now.getTime();
  const l24 = REMINDER_LEADS.booking_reminder * MIN;
  const l2 = REMINDER_LEADS.booking_reminder_2h * MIN;
  if (left <= 0) return { send: null, stamp24: false, stamp2: false };
  const since = (b.confirmedAt ?? b.createdAt).getTime();
  const existed = (lead: number) => since <= b.start.getTime() - lead;
  const want24 = !b.sent24 && left <= l24 && left >= LATEST_24H && existed(l24);
  const want2 = !b.sent2 && left <= l2 && existed(l2);
  const stamp24 = !b.sent24 && left <= l24 && (want24 || left < LATEST_24H || !existed(l24));
  const stamp2 = !b.sent2 && left <= l2;
  return { send: want24 ? "booking_reminder" : want2 ? "booking_reminder_2h" : null, stamp24, stamp2 };
}

/** Tries before a failing email is given up (a bad address must not be retried every tick). */
export const MAX_EMAIL_ATTEMPTS = 3;

/** After a send: stamp the row as done (sent, skipped, deduped, or failed for the last time) or keep it for a retry. */
export function afterSend(result: "sent" | "duplicate" | "skipped" | "failed", attempts: number):
  { stamp: boolean; attempts: number } {
  if (result !== "failed") return { stamp: true, attempts };
  const next = attempts + 1;
  return { stamp: next >= MAX_EMAIL_ATTEMPTS, attempts: next };
}

/** The studio's local date today and tomorrow if its evening digest is due now, else null.
 *  Due from `hour` local time until midnight, once per local date. */
export function digestTarget(now: Date, timeZone: string, sentOn: string | null, hour = 18):
  { today: string; tomorrow: string } | null {
  if (new TZDate(now.getTime(), timeZone).getHours() < hour) return null;
  const today = localDateOf(now, timeZone);
  if (sentOn !== null && sentOn >= today) return null;
  return { today, tomorrow: addDays(today, 1) };
}

/** `Authorization: Bearer <secret>`, compared in constant time. */
export function bearerOk(header: string | null, secret: string): boolean {
  if (!header?.startsWith("Bearer ") || !secret) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
