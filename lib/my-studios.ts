import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export type MyStudio = {
  id: string; slug: string; name: string; status: "draft" | "live" | "suspended"; onboarding_step: string; role: "owner" | "staff";
};

/** The studios someone works in. Goes through their memberships: RLS alone also returns every live studio. */
export async function listMyStudios(supabase: SupabaseClient<Database>, userId: string): Promise<MyStudio[]> {
  const { data, error } = await supabase.from("studio_members")
    .select("role, studios(id, slug, name, status, onboarding_step)").eq("user_id", userId);
  if (error) throw new Error(`my studios: ${error.message}`);
  return (data ?? []).flatMap((m) => (m.studios ? [{ ...m.studios, role: m.role }] : [])).sort((a, b) => a.name.localeCompare(b.name, "fr"));
}
