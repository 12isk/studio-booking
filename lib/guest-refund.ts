import { z } from "zod";
import { getDictionary, type Locale } from "@/lib/i18n";

/** The studio's cancellation rule: refund `percent` when at least `hours_before` hours remain. */
export const RefundRule = z.object({
  tiers: z.array(z.object({
    hours_before: z.number().min(0),
    percent: z.number().int().min(0).max(100),
  })).min(1),
});
export type RefundRule = z.infer<typeof RefundRule>;

/** Same rule as SQL `refund_percent`: the tier with the largest hours_before <= hours left; 0 if none. */
export function refundPercent(rule: RefundRule, hoursBefore: number): number {
  let best: RefundRule["tiers"][number] | null = null;
  for (const t of rule.tiers) {
    if (t.hours_before <= hoursBefore && (!best || t.hours_before > best.hours_before)) best = t;
  }
  return best?.percent ?? 0;
}

/** Preview of what `cancel_booking_by_client` will refund (the SQL is authoritative). */
export function guestRefund(args: {
  status: string; start: Date; now: Date; paidMinor: number; snapshot: unknown; studioRule: unknown;
}): { percent: number; amountMinor: number } {
  const { status, start, now, paidMinor } = args;
  if (start.getTime() <= now.getTime()) return { percent: 0, amountMinor: 0 };
  let percent: number;
  if (status === "pending_approval") percent = 100;
  else if (status === "confirmed") {
    const rule = RefundRule.safeParse(args.snapshot).data ?? RefundRule.safeParse(args.studioRule).data;
    percent = rule ? refundPercent(rule, (start.getTime() - now.getTime()) / 3_600_000) : 0;
  } else return { percent: 0, amountMinor: 0 };
  return { percent, amountMinor: Math.floor((paidMinor * percent) / 100) };
}

/** The rule in words, most generous tier first, for the guest's bookings page. */
export function refundRuleLines(rule: RefundRule, locale: Locale): string[] {
  const t = getDictionary(locale).lookup.rule;
  const f = (s: string, v: Record<string, number>) => s.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));
  const tiers = [...rule.tiers].sort((a, b) => b.hours_before - a.hours_before);
  if (tiers.length === 1 && tiers[0].hours_before === 0) {
    return [tiers[0].percent === 100 ? t.full : f(t.until, { p: tiers[0].percent })];
  }
  const lines: string[] = [];
  tiers.forEach((tier, i) => {
    const h = tier.hours_before, p = tier.percent;
    if (i === 0) lines.push(f(t.over, { h, p }));
    else if (h === 0) lines.push(f(t.under, { h: tiers[i - 1].hours_before, p }));
    else lines.push(f(t.between, { from: h, to: tiers[i - 1].hours_before, p }));
  });
  const last = tiers[tiers.length - 1];
  if (last.hours_before > 0) lines.push(f(t.under, { h: last.hours_before, p: 0 }));
  return lines;
}
