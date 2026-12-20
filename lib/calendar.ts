import "server-only";
import { createSessionClient } from "@/lib/supabase/server";
import { parseRange } from "@/lib/time";

export type CalBooking = {
  id: string; roomId: string; start: Date; end: Date; status: "hold" | "pending_approval" | "confirmed";
  guestName: string; reference: string; source: string;
};
export type CalBlock = { id: string; roomId: string | null; start: Date; end: Date; reason: string | null };

/** Hidden rooms are left out unless they have a booking here: one can still land on a room hidden meanwhile (a late
 *  deposit, a form already open), and staff must see it.
 *  Bookings that hold a slot + blocked time overlapping [from, to), read through RLS as the signed-in member. */
export async function loadCalendar(studioId: string, from: Date, to: Date) {
  const supabase = await createSessionClient();
  const window = `[${from.toISOString()},${to.toISOString()})`;
  const [rooms, bookings, blocks, hours] = await Promise.all([
    supabase.from("rooms").select("id, name, is_active").eq("studio_id", studioId).order("sort"),
    supabase.from("bookings")
      .select("id, room_id, during, status, guest_name, reference, source, hold_expires_at")
      .eq("studio_id", studioId).in("status", ["hold", "pending_approval", "confirmed"]).overlaps("during", window),
    supabase.from("blocked_slots").select("id, room_id, during, reason").eq("studio_id", studioId).overlaps("during", window),
    supabase.from("opening_hours").select("weekday, start_minute, end_minute, room_id").eq("studio_id", studioId),
  ]);
  for (const r of [rooms, bookings, blocks, hours]) if (r.error) throw r.error;
  const now = Date.now();
  const held = bookings.data!.filter((b) => !(b.status === "hold" && b.hold_expires_at && Date.parse(b.hold_expires_at) < now));
  return {
    rooms: rooms.data!.filter((r) => r.is_active || held.some((b) => b.room_id === r.id)),
    hours: hours.data!,
    bookings: held
      .map((b): CalBooking => {
        const r = parseRange(b.during);
        return { id: b.id, roomId: b.room_id, start: r.start, end: r.end, status: b.status as CalBooking["status"], guestName: b.guest_name, reference: b.reference, source: b.source };
      }),
    blocks: blocks.data!.map((b): CalBlock => ({ id: b.id, roomId: b.room_id, reason: b.reason, ...parseRange(b.during) })),
  };
}
