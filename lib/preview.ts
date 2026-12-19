import "server-only";
import { readHours, readOfferings } from "@/lib/catalog";
import { bookable } from "@/lib/offerings";
import { createSessionClient } from "@/lib/supabase/server";
import { PUBLIC_COLUMNS, type PublicStudio } from "@/lib/tenant";

/** What the public page will show of a studio that isn't online yet. Read with the owner's session, never cached. */
export async function loadDraft(studioId: string) {
  const sb = await createSessionClient();
  const [{ data: studio, error }, { data: rooms, error: roomsError }, offerings, hours] = await Promise.all([
    sb.from("studios").select(PUBLIC_COLUMNS).eq("id", studioId).single(),
    sb.from("rooms").select("id, name, description, photo_path").eq("studio_id", studioId).eq("is_active", true).order("sort"),
    readOfferings(sb, studioId), readHours(sb, studioId),
  ]);
  if (error || roomsError) throw new Error(`preview: ${(error ?? roomsError)!.message}`);
  return { studio: studio as unknown as PublicStudio, rooms, offerings: bookable(offerings, rooms), hours };
}
