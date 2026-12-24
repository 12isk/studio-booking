import type { SubscriptionPayment } from "@/lib/billing";
import { dateLabel } from "@/lib/format";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { formatMoney, type Currency } from "@/lib/money";

const t = fr.billing;
const methods: Record<string, string> = t.methods;

/** What a studio has paid the platform, newest first. */
export function PaymentList({ payments, timezone }: { payments: SubscriptionPayment[]; timezone: string }) {
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {payments.map((p, i) => (
        <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-3">
          <span className="min-w-0 break-words text-[14px]">{dateLabel(p.createdAt, timezone)}<span className="text-ink-2"> · {methods[p.method] ?? p.method}{p.reference && ` · ${p.reference}`}</span></span>
          <span className="timecode text-[14px]">{formatMoney(p.amountMinor, p.currency as Currency)}</span>
          <span className="w-full text-[13px] text-ink-3">{fill(t.paidUntil, { date: dateLabel(p.paidUntil, timezone) })}</span>
        </li>
      ))}
    </ul>
  );
}
