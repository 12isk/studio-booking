import { z } from "zod";
import { RefundRule } from "@/lib/guest-refund";

/** A typed whole number; an empty field is an error, not 0. */
export const whole = (min: number, max: number) => z.string().trim().regex(/^\d{1,5}$/).transform(Number).pipe(z.number().min(min).max(max));

export const BookingLimits = z.object({ bufferMinutes: whole(0, 240), leadTimeMinutes: whole(0, 43_200), horizonDays: whole(1, 365) });

// The cancellation rule as three fields: full refund until X hours before, part of it until Y hours, then nothing.

export type RuleFields = { fullHours: number; partialPercent: number; partialHours: number };
export const DEFAULT_RULE: RuleFields = { fullHours: 48, partialPercent: 50, partialHours: 24 };

const ruleShape = { fullHours: whole(0, 720), partialPercent: whole(0, 100), partialHours: whole(0, 720) };
const tidyRule = <T extends RuleFields>(r: T, ctx: z.RefinementCtx): T => {
  if (r.partialPercent === 0) return { ...r, partialHours: 0 };
  if (r.partialHours >= r.fullHours) ctx.addIssue({ code: "custom", path: ["partialHours"], message: "invalid" });
  return r;
};
export const RuleFieldsInput = z.object(ruleShape).transform(tidyRule);
export const RulesInput = z.object({
  bookingMode: z.enum(["request", "instant"]), depositPercent: whole(10, 100), requestExpiryHours: whole(1, 168), ...ruleShape,
}).transform(tidyRule);

export function ruleFromFields(f: RuleFields): RefundRule {
  const tiers = [{ hours_before: f.fullHours, percent: 100 }];
  if (f.partialPercent > 0) tiers.push({ hours_before: f.partialHours, percent: f.partialPercent });
  if (tiers[tiers.length - 1].hours_before > 0) tiers.push({ hours_before: 0, percent: 0 });
  return { tiers };
}

/** null when the three fields can't say exactly what the rule says. */
export function fieldsFromRule(rule: unknown): RuleFields | null {
  const parsed = RefundRule.safeParse(rule);
  if (!parsed.success) return null;
  const tiers = [...parsed.data.tiers].sort((a, b) => b.hours_before - a.hours_before);
  const [full, partial] = tiers;
  const fields = { fullHours: full.hours_before, partialPercent: partial?.percent ?? 0, partialHours: partial?.percent ? partial.hours_before : 0 };
  const typed = RuleFieldsInput.safeParse({ fullHours: String(fields.fullHours), partialPercent: String(fields.partialPercent), partialHours: String(fields.partialHours) });
  return typed.success && JSON.stringify(ruleFromFields(typed.data).tiers) === JSON.stringify(tiers.map((t) => ({ hours_before: t.hours_before, percent: t.percent }))) ? typed.data : null;
}
