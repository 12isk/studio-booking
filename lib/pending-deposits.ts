import "server-only";
import { createSessionClient } from "@/lib/supabase/server";
import { pendingDepositWindow, toPendingDeposit, type PendingDeposit } from "@/lib/deposits";

/** Deposits staff are waiting for: running holds, plus holds that ran out or that staff released in the last 72 h
 *  (a late transfer can still be confirmed). Session client, so RLS limits it to the user's studio. */
export async function loadPendingDeposits(studioId: string, now = new Date()): Promise<PendingDeposit[]> {
  const supabase = await createSessionClient();
  const { holdsSince: since, paymentsSince } = pendingDepositWindow(now);
  const { data: payments, error: payError } = await supabase
    .from("payments").select("booking_id, status")
    .eq("studio_id", studioId).eq("provider", "manual").in("status", ["pending", "expired", "failed"])
    .gte("created_at", paymentsSince);
  if (payError) throw payError;
  const ids = [...new Set((payments ?? []).map((p) => p.booking_id))];
  if (ids.length === 0) return [];

  const [{ data: bookings, error }, { data: rooms }] = await Promise.all([
    supabase.from("bookings")
      .select("id, reference, guest_name, guest_phone, room_id, during, status, hold_expires_at, deposit_minor, currency")
      .in("id", ids).in("status", ["hold", "expired"]).gte("hold_expires_at", since),
    supabase.from("rooms").select("id, name").eq("studio_id", studioId),
  ]);
  if (error) throw error;
  return (bookings ?? [])
    .map((b) => toPendingDeposit({
      ...b, room: rooms?.find((r) => r.id === b.room_id)?.name ?? "",
      payment_status: payments?.find((p) => p.booking_id === b.id)?.status ?? "pending",
    }, now))
    .sort((a, b) => Number(a.expired) - Number(b.expired) || a.start.getTime() - b.start.getTime());
}

/** Running (not expired) deposits, for the nav badge. Bounded to the same window as the queue, so a pending row
 *  that `expire-holds` missed can't keep the badge up forever. */
export async function countPendingDeposits(studioId: string, now = new Date()): Promise<number> {
  try {
    const supabase = await createSessionClient();
    const { count, error } = await supabase.from("payments").select("id", { count: "exact", head: true })
      .eq("studio_id", studioId).eq("provider", "manual").eq("status", "pending")
      .gte("created_at", pendingDepositWindow(now).paymentsSince);
    if (error) throw error;
    return count ?? 0;
  } catch (e) {
    console.error("countPendingDeposits", e); // a badge must never take the dashboard sidebar down
    return 0;
  }
}
