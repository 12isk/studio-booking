"use server";
import { revalidatePath } from "next/cache";
import { completeStep } from "@/app/onboarding/actions";
import { BookingLimits } from "@/lib/booking-rules";
import { getStudioContext } from "@/lib/dashboard";
import { revalidateStudioHosts } from "@/lib/studio-cache";
import { hoursFromForm } from "@/lib/opening-hours";
import { createSessionClient } from "@/lib/supabase/server";

type Refusal = "empty" | "invalid" | "failed" | "ownerOnly";
export type HoursState = { status: "idle" | "saved" | "error"; message?: Refusal; at?: number };
const refuse = (message: Refusal): HoursState => ({ status: "error", message });

// Owner's session. set_opening_hours() replaces the week in one go and checks is_owner() itself.
export async function saveHours(slug: string, _: HoursState, form: FormData): Promise<HoursState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return refuse("ownerOnly");
  const hours = hoursFromForm(form);
  if (!hours.ok) return refuse(hours.error);
  const limits = BookingLimits.safeParse({
    bufferMinutes: form.get("bufferMinutes"), leadTimeMinutes: form.get("leadTimeMinutes"), horizonDays: form.get("horizonDays"),
  });
  if (!limits.success) return refuse("invalid");

  const supabase = await createSessionClient();
  const { error } = await supabase.from("studios").update({
    buffer_minutes: limits.data.bufferMinutes, lead_time_minutes: limits.data.leadTimeMinutes, horizon_days: limits.data.horizonDays,
  }).eq("id", ctx.studio.id);
  if (error) { console.error("booking limits", error); return refuse("failed"); }
  const { error: hoursError } = await supabase.rpc("set_opening_hours", { p_studio: ctx.studio.id, p_hours: hours.rows });
  if (hoursError) { console.error("set_opening_hours", hoursError); return refuse("failed"); }

  await revalidateStudioHosts(ctx.studio.id, slug);
  if (form.get("wizard")) await completeStep(slug, "horaires");
  revalidatePath(`/d/${slug}`, "layout");
  return { status: "saved", at: Date.now() };
}
