import { parseRange } from "@/lib/time";
import type { Currency } from "@/lib/money";

export type PendingDeposit = {
  bookingId: string;
  reference: string;
  guestName: string;
  guestPhone: string | null;
  room: string;
  start: Date;
  end: Date;
  depositMinor: number;
  currency: Currency;
  holdExpiresAt: Date | null;
  expired: boolean;
  /** Staff let the slot go ("Libérer le créneau"): the payment is `failed`. */
  released: boolean;
};

type Row = {
  id: string; reference: string; guest_name: string; guest_phone: string | null; room: string; during: string;
  status: string; hold_expires_at: string | null; deposit_minor: number; currency: string; payment_status: string;
};

/** Pure: a hold past its deadline already counts as expired, even before the cron job flips it. */
export function toPendingDeposit(row: Row, now: Date): PendingDeposit {
  const { start, end } = parseRange(row.during);
  const holdExpiresAt = row.hold_expires_at ? new Date(row.hold_expires_at) : null;
  return {
    bookingId: row.id, reference: row.reference, guestName: row.guest_name, guestPhone: row.guest_phone, room: row.room,
    start, end, depositMinor: row.deposit_minor, currency: row.currency as Currency, holdExpiresAt,
    expired: row.status === "expired" || (holdExpiresAt !== null && holdExpiresAt.getTime() <= now.getTime()),
    released: row.payment_status === "failed",
  };
}

/** Bounds for the deposits queue: holds that ran out in the last 72 h, so payments created at most 72 h + the
 *  longest hold (48 h) ago. Keeps the query (and the id list it builds) small however old the studio gets. */
export function pendingDepositWindow(now: Date): { holdsSince: string; paymentsSince: string } {
  const h = 3_600_000;
  return {
    holdsSince: new Date(now.getTime() - 72 * h).toISOString(),
    paymentsSince: new Date(now.getTime() - 120 * h).toISOString(),
  };
}
