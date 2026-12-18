import type { Currency } from "@/lib/money";

export type RefundReason = "client_cancel" | "studio_cancel" | "declined" | "request_expired" | "late_payment" | "manual";

/** One deposit staff must send back by hand. */
export type RefundTask = {
  refundId: string;
  bookingId: string;
  reference: string;
  guestName: string;
  guestPhone: string | null;
  amountMinor: number;
  currency: Currency;
  reason: RefundReason;
  method: string | null;
  payerPhone: string | null;
  createdAt: Date;
  ageHours: number;
};

export type RefundRow = {
  id: string; booking_id: string; amount_minor: number; reason: string; created_at: string;
  reference: string; guest_name: string; guest_phone: string | null; currency: string;
  method: string | null; payer_phone: string | null;
};

/** Pure: refund row (joined with its booking and payment) to a queue item. */
export function toRefundTask(row: RefundRow, now: Date): RefundTask {
  const createdAt = new Date(row.created_at);
  return {
    refundId: row.id, bookingId: row.booking_id, reference: row.reference, guestName: row.guest_name,
    guestPhone: row.guest_phone, amountMinor: row.amount_minor, currency: row.currency as Currency,
    reason: row.reason as RefundReason, method: row.method, payerPhone: row.payer_phone, createdAt,
    ageHours: Math.floor((now.getTime() - createdAt.getTime()) / 3_600_000),
  };
}

/** Pure: how long a refund has waited. From 48 h it counts in days and is flagged late (French: dashboard copy). */
export function refundAgeLabel(ageHours: number): { text: string; late: boolean } {
  return ageHours < 48
    ? { text: `depuis ${ageHours} h`, late: false }
    : { text: `depuis ${Math.floor(ageHours / 24)} j`, late: true };
}

/** Pure: a refund of 0 (guest cancelled too late) means the studio kept the deposit. */
export function refundKept(r: { amount_minor: number; status: string }): boolean {
  return r.amount_minor === 0 && r.status === "succeeded";
}
