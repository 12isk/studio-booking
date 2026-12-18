import "server-only";
import { createSessionClient } from "@/lib/supabase/server";
import { parseRange } from "@/lib/time";
import { openRequests, requestDeadline } from "@/lib/booking-status";

export type PendingRequest = {
  reference: string; guestName: string; roomId: string; start: Date; end: Date;
  /** Expiry or session start, whichever comes first. */
  deadline: Date;
};

/** Paid requests staff can still answer, soonest deadline first (a request past its deadline is left to the
 *  expire-requests job). Session client, so RLS limits it to the user's studio. */
export async function loadPendingRequests(studioId: string, now = new Date()): Promise<PendingRequest[]> {
  const supabase = await createSessionClient();
  const { data, error } = await supabase.from("bookings")
    .select("reference, guest_name, room_id, during, request_expires_at")
    .eq("studio_id", studioId).eq("status", "pending_approval")
    .order("request_expires_at", { ascending: true, nullsFirst: false }).limit(50);
  if (error) throw error;
  const rows = (data ?? [])
    .map((b) => {
      const { start, end } = parseRange(b.during);
      return {
        reference: b.reference, guestName: b.guest_name, roomId: b.room_id, start, end,
        deadline: requestDeadline(b.request_expires_at ? new Date(b.request_expires_at) : null, start),
      };
    })
    .sort((a, b) => a.deadline.getTime() - b.deadline.getTime());
  return openRequests(rows, now);
}

/** For the nav badge: a head count with the same rule as the list (not expired, not started). Never takes the
 *  sidebar down. */
export async function countPendingRequests(studioId: string, now = new Date()): Promise<number> {
  try {
    const supabase = await createSessionClient();
    const at = now.toISOString();
    const { count, error } = await supabase.from("bookings").select("id", { count: "exact", head: true })
      .eq("studio_id", studioId).eq("status", "pending_approval")
      .or(`request_expires_at.is.null,request_expires_at.gt.${at}`)
      .rangeGt("during", `[${at},${at}]`);
    if (error) throw error;
    return count ?? 0;
  } catch (e) {
    console.error("countPendingRequests", e);
    return 0;
  }
}
