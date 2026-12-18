import "server-only";
import { createSessionClient } from "@/lib/supabase/server";
import { dayWindow } from "@/lib/availability";
import { parseRange, toRange } from "@/lib/time";
import type { PublicOffering } from "@/lib/catalog";
import type { AddonPrice } from "@/lib/pricing";
import type { Busy, OpeningWindow } from "@/lib/slots";

// The staff booking flow reads through the member's session (RLS), not the public cache:
// it must work for a draft studio and show up-to-the-minute data.

export async function loadManualCatalog(studioId: string) {
  const supabase = await createSessionClient();
  const [studio, rooms, offerings, addons, hours] = await Promise.all([
    supabase.from("studios").select("slot_step_minutes, buffer_minutes").eq("id", studioId).single(),
    supabase.from("rooms").select("id, name").eq("studio_id", studioId).eq("is_active", true).order("sort"),
    supabase.from("offerings")
      .select("id, name, kind, price_minor, duration_minutes, min_minutes, max_minutes, room_id, description")
      .eq("studio_id", studioId).eq("is_active", true).order("sort"),
    supabase.from("addons").select("id, name, per_hour, price_minor").eq("studio_id", studioId).eq("is_active", true).order("name"),
    supabase.from("opening_hours").select("weekday, start_minute, end_minute, room_id").eq("studio_id", studioId).order("weekday").order("start_minute"),
  ]);
  for (const r of [studio, rooms, offerings, addons, hours]) if (r.error) throw r.error;
  return {
    rules: { stepMinutes: studio.data!.slot_step_minutes, bufferMinutes: studio.data!.buffer_minutes },
    rooms: rooms.data ?? [],
    offerings: (offerings.data ?? []).map((o): PublicOffering => ({
      id: o.id, name: o.name, kind: o.kind, priceMinor: o.price_minor, durationMinutes: o.duration_minutes,
      minMinutes: o.min_minutes, maxMinutes: o.max_minutes, roomId: o.room_id, description: o.description,
    })),
    addons: (addons.data ?? []).map((a): AddonPrice => ({ id: a.id, name: a.name, perHour: a.per_hour, priceMinor: a.price_minor })),
    hours: (hours.data ?? []).map((h): OpeningWindow => ({ weekday: h.weekday, startMinute: h.start_minute, endMinute: h.end_minute, roomId: h.room_id })),
  };
}

/** Busy ranges of one room around a local day: active bookings (expired holds excluded) and blocked time. */
export async function loadStaffBusy(studioId: string, roomId: string, date: string, timeZone: string): Promise<Busy[]> {
  const { from, to } = dayWindow(date, timeZone);
  const window = toRange(from, to);
  const supabase = await createSessionClient();
  const [bookings, blocks] = await Promise.all([
    supabase.from("bookings").select("occupied, status, hold_expires_at")
      .eq("studio_id", studioId).eq("room_id", roomId)
      .in("status", ["hold", "pending_approval", "confirmed"]).overlaps("occupied", window),
    supabase.from("blocked_slots").select("during, room_id")
      .eq("studio_id", studioId).overlaps("during", window),
  ]);
  if (bookings.error) throw bookings.error;
  if (blocks.error) throw blocks.error;
  const now = Date.now();
  return [
    ...(bookings.data ?? [])
      .filter((b) => !(b.status === "hold" && b.hold_expires_at && Date.parse(b.hold_expires_at) < now))
      .map((b) => parseRange(b.occupied)),
    ...(blocks.data ?? []).filter((b) => b.room_id === null || b.room_id === roomId).map((b) => parseRange(b.during)),
  ];
}
