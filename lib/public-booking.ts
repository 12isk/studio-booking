import "server-only";
import { createAnonClient } from "@/lib/supabase/anon";
import { getStudioByHost, getRooms, type PublicStudio } from "@/lib/tenant";
import { getAddons, getHours, getOfferings } from "@/lib/catalog";
import { busyFromRpc, dayWindow, sessionMinutes, slotsFor } from "@/lib/availability";
import type { Busy } from "@/lib/slots";

/** Everything the public booking flow needs about one live studio (cached reads). */
export async function loadCatalog(host: string) {
  const studio = await getStudioByHost(host);
  if (!studio) return null;
  const [rooms, offerings, addons, hours] = await Promise.all([
    getRooms(host, studio.id), getOfferings(host, studio.id), getAddons(host, studio.id), getHours(host, studio.id),
  ]);
  return { studio, rooms, offerings, addons, hours };
}

/** Live busy ranges for one room around a local day. Never cached: availability changes every minute. */
export async function loadBusy(studio: PublicStudio, roomId: string, date: string): Promise<Busy[]> {
  const { from, to } = dayWindow(date, studio.timezone);
  const { data, error } = await createAnonClient().rpc("busy_ranges", {
    p_studio: studio.id, p_from: from.toISOString(), p_to: to.toISOString(),
  });
  if (error) throw error;
  return busyFromRpc(data ?? [], roomId);
}

export async function loadSlots(host: string, q: { offeringId: string; roomId: string; date: string; minutes?: number }) {
  const cat = await loadCatalog(host);
  if (!cat) return null;
  const offering = cat.offerings.find((o) => o.id === q.offeringId);
  if (!offering || !cat.rooms.some((r) => r.id === q.roomId)) return [];
  const minutes = sessionMinutes(offering, q.minutes);
  if (!minutes) return [];
  const busy = await loadBusy(cat.studio, q.roomId, q.date);
  return slotsFor({ date: q.date, roomId: q.roomId, minutes, rules: cat.studio, hours: cat.hours, busy, now: new Date() });
}
