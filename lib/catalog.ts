import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createAnonClient } from "@/lib/supabase/anon";
import { hostTag } from "@/lib/tenant";
import type { OfferingPrice, AddonPrice } from "@/lib/pricing";
import type { OpeningWindow } from "@/lib/slots";

// Public catalogue of a live studio. Cached with the studio's host tag, like the studio itself.

export type PublicOffering = OfferingPrice & { roomId: string | null; description: string | null };

export async function getOfferings(host: string, studioId: string): Promise<PublicOffering[]> {
  "use cache";
  cacheTag(hostTag(host));
  cacheLife("minutes");
  const { data, error } = await createAnonClient()
    .from("offerings")
    .select("id, name, kind, price_minor, duration_minutes, min_minutes, max_minutes, room_id, description")
    .eq("studio_id", studioId).eq("is_active", true).order("sort");
  if (error) throw error;
  return data.map((o) => ({
    id: o.id, name: o.name, kind: o.kind, priceMinor: o.price_minor, durationMinutes: o.duration_minutes,
    minMinutes: o.min_minutes, maxMinutes: o.max_minutes, roomId: o.room_id, description: o.description,
  }));
}

export async function getAddons(host: string, studioId: string): Promise<AddonPrice[]> {
  "use cache";
  cacheTag(hostTag(host));
  cacheLife("minutes");
  const { data, error } = await createAnonClient()
    .from("addons").select("id, name, per_hour, price_minor").eq("studio_id", studioId).eq("is_active", true).order("name");
  if (error) throw error;
  return data.map((a) => ({ id: a.id, name: a.name, perHour: a.per_hour, priceMinor: a.price_minor }));
}

export async function getHours(host: string, studioId: string): Promise<OpeningWindow[]> {
  "use cache";
  cacheTag(hostTag(host));
  cacheLife("minutes");
  const { data, error } = await createAnonClient()
    .from("opening_hours").select("weekday, start_minute, end_minute, room_id").eq("studio_id", studioId)
    .order("weekday").order("start_minute");
  if (error) throw error;
  return data.map((h) => ({ weekday: h.weekday, startMinute: h.start_minute, endMinute: h.end_minute, roomId: h.room_id }));
}
