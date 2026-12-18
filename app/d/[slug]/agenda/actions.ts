"use server";
import { redirect } from "next/navigation";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";

// regenerate_ics_token() replaces only the caller's own link; other members' links keep working.
export async function regenerateIcsLink(slug: string) {
  const ctx = await getStudioContext(slug);
  const supabase = await createSessionClient();
  const { error } = await supabase.rpc("regenerate_ics_token", { p_studio: ctx.studio.id });
  if (error) {
    console.error("regenerate_ics_token", error);
    redirect(`/d/${slug}/agenda?result=failed`);
  }
  redirect(`/d/${slug}/agenda?result=regenerated`);
}
