import { createSessionClient } from "@/lib/supabase/server";
import { hoursToForm } from "@/lib/opening-hours";
import { HoursForm } from "./form";

/** The studio's week, shared by the settings page and the setup. Hours set for one room only are left alone. */
export async function HoursEditor({ slug, studioId, wizard }: { slug: string; studioId: string; wizard?: string }) {
  const supabase = await createSessionClient();
  const [{ data: rows, error }, { data: studio, error: studioError }] = await Promise.all([
    supabase.from("opening_hours").select("weekday, start_minute, end_minute").eq("studio_id", studioId).is("room_id", null),
    supabase.from("studios").select("buffer_minutes, lead_time_minutes, horizon_days").eq("id", studioId).single(),
  ]);
  if (error || studioError) throw new Error(`hours: ${(error ?? studioError)!.message}`);
  return <HoursForm slug={slug} {...hoursToForm(rows)} buffer={studio.buffer_minutes} lead={studio.lead_time_minutes} horizon={studio.horizon_days} wizard={wizard} />;
}
