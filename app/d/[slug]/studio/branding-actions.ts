"use server";
import { revalidatePath } from "next/cache";
import { completeStep } from "@/app/onboarding/actions";
import { getStudioContext } from "@/lib/dashboard";
import { revalidateStudioHosts } from "@/lib/studio-cache";
import { BrandingInput } from "@/lib/studio-settings";
import { createSessionClient } from "@/lib/supabase/server";

export type BrandingState = { status: "idle" | "saved" | "error"; message?: "invalid" | "failed" | "ownerOnly"; at?: number };

// Owner's session: studios_owner_update and branding_owner_write apply. The setup sends the same form with `wizard`.
export async function saveBranding(slug: string, _: BrandingState, form: FormData): Promise<BrandingState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return { status: "error", message: "ownerOnly" };
  const parsed = BrandingInput(ctx.studio.id).safeParse({ logoPath: form.get("logoPath") ?? "", color: form.get("color"), color2: form.get("color2") ?? "", angle: form.get("angle") ?? "135" });
  if (!parsed.success) return { status: "error", message: "invalid" };

  const supabase = await createSessionClient();
  const { data: before } = await supabase.from("studios").select("logo_path").eq("id", ctx.studio.id).single();
  const { error } = await supabase.from("studios")
    .update({ logo_path: parsed.data.logoPath, primary_color: parsed.data.color, brand_color_2: parsed.data.color2, brand_angle: parsed.data.angle }).eq("id", ctx.studio.id);
  if (error) { console.error("branding", error); return { status: "error", message: "failed" }; }
  if (before?.logo_path && before.logo_path !== parsed.data.logoPath) await supabase.storage.from("branding").remove([before.logo_path]);

  await revalidateStudioHosts(ctx.studio.id, slug);
  if (form.get("wizard")) await completeStep(slug, "image");
  revalidatePath(`/d/${slug}/studio`);
  return { status: "saved", at: Date.now() };
}
