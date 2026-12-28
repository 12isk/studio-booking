import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createAnonClient } from "@/lib/supabase/anon";
import { parseHost } from "@/lib/host";
import { env } from "@/lib/env";
import type { Json } from "@/lib/database.types";

export const PUBLIC_COLUMNS =
  "id, slug, name, status, country, currency, timezone, locale, logo_path, primary_color, brand_color_2, brand_angle, " +
  "contact_email, contact_phone, address, booking_mode, deposit_percent, refund_rule, slot_step_minutes, " +
  "lead_time_minutes, horizon_days, buffer_minutes, hold_minutes, cover_path, tagline, gallery_paths";

export type PublicStudio = {
  id: string; slug: string; name: string; status: string; country: string; currency: "EUR" | "XOF"; timezone: string;
  locale: string; logo_path: string | null; primary_color: string; brand_color_2: string | null; brand_angle: number;
  contact_email: string | null; contact_phone: string | null; address: string | null;
  booking_mode: "request" | "instant"; deposit_percent: number; refund_rule: Json;
  slot_step_minutes: number; lead_time_minutes: number; horizon_days: number; buffer_minutes: number; hold_minutes: number;
  cover_path: string | null; tagline: string | null; gallery_paths: string[];
};

export type PublicRoom = { id: string; name: string; description: string | null; photo_path: string | null };

/** Cache tag for a host. Settings saves call revalidateTag(hostTag(host), "max") for each of the studio's hosts.
 *  Keep cacheLife("minutes") on these reads: a save clears the tag only on the server instance that ran it, so the one
 *  minute is what stops the other instances from showing (and charging) an old price. */
export const hostTag = (host: string) => `host:${host}`;

/** A suspended studio keeps its page, but nobody can book online (the database refuses it too: studio_closed). */
export const bookingOpen = (studio: { status: string }) => studio.status !== "suspended";

/** RLS shows the anon role live studios and suspended ones that were live before, so drafts resolve to null. */
export async function getStudioByHost(host: string): Promise<PublicStudio | null> {
  "use cache";
  cacheTag(hostTag(host));
  cacheLife("minutes");

  const target = parseHost(host, env.rootDomain);
  const sb = createAnonClient();
  if (target.kind === "slug") {
    const { data, error } = await sb.from("studios").select(PUBLIC_COLUMNS).eq("slug", target.slug).maybeSingle();
    if (error) throw error;
    return (data as unknown as PublicStudio | null) ?? null;
  }
  if (target.kind === "custom") {
    const { data, error } = await sb
      .from("studio_domains")
      .select(`studio:studios(${PUBLIC_COLUMNS})`)
      .eq("hostname", target.hostname)
      .maybeSingle();
    if (error) throw error;
    return ((data?.studio ?? null) as unknown as PublicStudio | null) ?? null;
  }
  return null;
}

/** Active rooms of a live studio, cached with the studio's host tag. */
export async function getRooms(host: string, studioId: string) {
  "use cache";
  cacheTag(hostTag(host));
  cacheLife("minutes");
  const { data, error } = await createAnonClient()
    .from("rooms").select("id, name, description, photo_path").eq("studio_id", studioId).eq("is_active", true).order("sort");
  if (error) throw error;
  return data;
}
