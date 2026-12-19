"use server";
import { revalidatePath } from "next/cache";
import { completeStep } from "@/app/onboarding/actions";
import { getStudioContext } from "@/lib/dashboard";
import { revalidateStudioHosts } from "@/lib/studio-cache";
import { RulesInput, ruleFromFields } from "@/lib/booking-rules";
import { createSessionClient } from "@/lib/supabase/server";

type Refusal = "invalid" | "failed" | "ownerOnly";
export type RulesState = { status: "idle" | "saved" | "error"; message?: Refusal; at?: number };
const FIELDS = ["bookingMode", "depositPercent", "requestExpiryHours", "fullHours", "partialPercent", "partialHours"] as const;

// Owner's session. Bookings keep the rule they were made under (refund_rule_snapshot).
export async function saveRules(slug: string, _: RulesState, form: FormData): Promise<RulesState> {
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return { status: "error", message: "ownerOnly" };
  const parsed = RulesInput.safeParse(Object.fromEntries(FIELDS.map((k) => [k, form.get(k)])));
  if (!parsed.success) return { status: "error", message: "invalid" };
  const r = parsed.data;
  const { error } = await (await createSessionClient()).from("studios").update({
    booking_mode: r.bookingMode, deposit_percent: r.depositPercent, request_expiry_hours: r.requestExpiryHours, refund_rule: ruleFromFields(r),
  }).eq("id", ctx.studio.id);
  if (error) { console.error("rules", error); return { status: "error", message: "failed" }; }

  await revalidateStudioHosts(ctx.studio.id, slug);
  if (form.get("wizard")) await completeStep(slug, "regles");
  revalidatePath(`/d/${slug}`, "layout");
  return { status: "saved", at: Date.now() };
}
