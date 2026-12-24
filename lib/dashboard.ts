import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";

export type StudioContext = {
  userId: string;
  email: string | null;
  role: "owner" | "staff";
  studio: { id: string; slug: string; name: string; status: "draft" | "live" | "suspended"; timezone: string; currency: string; country: string; refund_rule: unknown; onboarding_step: string; primary_color: string; brand_color_2: string | null; brand_angle: number };
  studios: { slug: string; name: string }[];
};

/** Signed-in user + their membership of the studio in the URL. RLS hides studios they don't belong to. */
export const getStudioContext = cache(async (slug: string): Promise<StudioContext> => {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");

  const [{ data: studios }, { data: memberships }] = await Promise.all([
    supabase.from("studios").select("id, slug, name, status, timezone, currency, country, refund_rule, onboarding_step, primary_color, brand_color_2, brand_angle").order("name"),
    supabase.from("studio_members").select("studio_id, role").eq("user_id", user.id),
  ]);
  const studio = studios?.find((s) => s.slug === slug);
  const role = memberships?.find((m) => m.studio_id === studio?.id)?.role;
  if (!studio || !role) notFound();
  return {
    userId: user.id, email: user.email ?? null, role, studio,
    studios: (studios ?? []).filter((s) => memberships?.some((m) => m.studio_id === s.id)).map((s) => ({ slug: s.slug, name: s.name })),
  };
});
