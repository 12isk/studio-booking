import "server-only";
import { notFound, redirect } from "next/navigation";
import { getStudioContext, type StudioContext } from "@/lib/dashboard";
import { isStep, type Step } from "@/lib/onboarding";
import { createSessionClient } from "@/lib/supabase/server";

/** The studio a setup page is about. Signed out: sign in and come back. Staff and strangers: 404.
 *  Already online: its dashboard. */
export async function getDraft(slug: string): Promise<StudioContext["studio"] & { step: Step }> {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/connexion?next=${encodeURIComponent("/onboarding")}`);
  const { role, studio } = await getStudioContext(slug);
  if (role !== "owner") notFound();
  if (studio.status !== "draft") redirect(`/d/${slug}`);
  return { ...studio, step: isStep(studio.onboarding_step) ? studio.onboarding_step : "studio" };
}
