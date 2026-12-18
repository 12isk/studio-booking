import "server-only";
import { createSessionClient } from "@/lib/supabase/server";
import { toRefundTask, type RefundTask } from "@/lib/refunds";

/** Deposits staff must send back by hand, oldest first. Session client, so RLS limits it to the user's studio. */
export async function loadRefundQueue(studioId: string, now = new Date()): Promise<RefundTask[]> {
  const supabase = await createSessionClient();
  const { data: refunds, error } = await supabase.from("refunds")
    .select("id, booking_id, payment_id, amount_minor, reason, created_at")
    .eq("studio_id", studioId).in("status", ["manual_required", "failed"])
    .order("created_at").limit(200);
  if (error) throw error;
  if (!refunds?.length) return [];

  const [{ data: bookings, error: bErr }, { data: payments, error: pErr }] = await Promise.all([
    supabase.from("bookings").select("id, reference, guest_name, guest_phone, currency")
      .in("id", [...new Set(refunds.map((r) => r.booking_id))]),
    supabase.from("payments").select("id, method, payer_phone")
      .in("id", [...new Set(refunds.map((r) => r.payment_id))]),
  ]);
  if (bErr) throw bErr;
  if (pErr) throw pErr;
  return refunds.flatMap((r) => {
    const b = bookings?.find((x) => x.id === r.booking_id);
    const p = payments?.find((x) => x.id === r.payment_id);
    if (!b) return [];
    return [toRefundTask({
      ...r, reference: b.reference, guest_name: b.guest_name, guest_phone: b.guest_phone, currency: b.currency,
      method: p?.method ?? null, payer_phone: p?.payer_phone ?? null,
    }, now)];
  });
}

/** For the nav badge: never takes the sidebar down. */
export async function countRefundTasks(studioId: string): Promise<number> {
  try {
    const supabase = await createSessionClient();
    const { count, error } = await supabase.from("refunds").select("id", { count: "exact", head: true })
      .eq("studio_id", studioId).in("status", ["manual_required", "failed"]);
    if (error) throw error;
    return count ?? 0;
  } catch (e) {
    console.error("countRefundTasks", e);
    return 0;
  }
}
