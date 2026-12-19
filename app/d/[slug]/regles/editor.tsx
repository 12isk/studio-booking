import { RefundRule, refundRuleLines } from "@/lib/guest-refund";
import { DEFAULT_RULE, fieldsFromRule } from "@/lib/booking-rules";
import { createSessionClient } from "@/lib/supabase/server";
import { RulesForm } from "./form";

/** Booking mode, deposit and cancellation rule, shared by the settings page and the setup. */
export async function RulesEditor({ slug, studioId, wizard }: { slug: string; studioId: string; wizard?: string }) {
  const { data, error } = await (await createSessionClient()).from("studios")
    .select("booking_mode, deposit_percent, request_expiry_hours, refund_rule").eq("id", studioId).single();
  if (error) throw new Error(`rules: ${error.message}`);
  const fields = fieldsFromRule(data.refund_rule);
  const saved = RefundRule.safeParse(data.refund_rule);
  const shown = fields ?? DEFAULT_RULE;
  return (
    <RulesForm slug={slug} wizard={wizard} custom={!fields && saved.success ? refundRuleLines(saved.data, "fr") : null} initial={{
      bookingMode: data.booking_mode, depositPercent: String(data.deposit_percent), requestExpiryHours: String(data.request_expiry_hours),
      fullHours: String(shown.fullHours), partialPercent: String(shown.partialPercent), partialHours: String(shown.partialHours),
    }} />
  );
}
