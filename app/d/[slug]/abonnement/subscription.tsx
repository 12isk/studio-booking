import { ArrowUpRight } from "lucide-react";
import { primaryBtn } from "@/components/form-bits";
import { PaymentList } from "@/components/payment-list";
import { readBilling, readPayments } from "@/lib/billing";
import { billingState, trialEnd } from "@/lib/billing-rules";
import { getStudioContext } from "@/lib/dashboard";
import { dateLabel } from "@/lib/format";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { formatMoney, type Currency } from "@/lib/money";
import { stripeMode } from "@/lib/payments/stripe-client";
import { createSessionClient } from "@/lib/supabase/server";
import { Card } from "./card";

const t = fr.billing;

export async function Subscription({ slug }: { slug: string }) {
  const { studio, role, asAdmin } = await getStudioContext(slug);
  if (role !== "owner") return <p className="text-[14px] text-ink-2">{t.ownerOnly}</p>;
  const supabase = await createSessionClient();
  const [b, payments] = await Promise.all([readBilling(supabase, studio.id), readPayments(supabase, studio.id)]);
  const now = new Date();
  const state = billingState(b, now);
  const overdue = b.due !== null && b.due <= now && state !== "ok";
  const byCard = studio.currency === "EUR" && stripeMode() !== null;
  const first = b.due && trialEnd(b.due, now);
  const day = b.due && dateLabel(b.due, studio.timezone);
  return (
    <div className="space-y-10">
      <section className="rounded-xl border border-line bg-surface p-5">
        {b.priceMinor === null ? (
          <>
            <h2 className="text-[20px] font-medium">{t.free}</h2>
            <p className="mt-1.5 text-[14px] text-ink-2">{t.freeHint}</p>
          </>
        ) : (
          <>
            <h2 className="timecode text-[20px]">{fill(t.perMonth, { amount: formatMoney(b.priceMinor, studio.currency as Currency) })}</h2>
            {overdue
              ? <p className="mt-1.5 text-[14px] text-rec-ink">{fill(t.late, { date: day! })}</p>
              : <p className="mt-1.5 text-[14px] text-ink-2">{`${t.next} : ${day}`}</p>}
          </>
        )}
      </section>
      {b.priceMinor !== null && (!byCard ? <PayByHand slug={slug} /> : asAdmin ? <p className="text-[14px] text-ink-2">{t.card.support}</p> : (
        <Card key={String(b.card)} slug={slug} paying={b.card} hint={!b.card && first ? fill(t.card.first, { date: dateLabel(new Date(first * 1000), studio.timezone) }) : null} />
      ))}
      <section>
        <h2 className="mb-3 text-[14px] font-medium">{t.history}</h2>
        {payments.length ? <PaymentList payments={payments} timezone={studio.timezone} /> : <p className="text-[14px] text-ink-2">{t.noHistory}</p>}
      </section>
    </div>
  );
}

/** Paid by hand, then recorded by the admin. PLATFORM_PAYMENT_NOTE: a mobile money number and its name, or a payment link. */
function PayByHand({ slug }: { slug: string }) {
  const note = process.env.PLATFORM_PAYMENT_NOTE?.trim();
  return (
    <section>
      <h2 className="mb-3 text-[14px] font-medium">{t.how}</h2>
      {!note ? <p className="text-[14px] text-ink-2">{t.contact}</p> : (
        <div className="space-y-3">
          {/^https:\/\/\S+$/.test(note)
            ? <a href={note} target="_blank" rel="noreferrer" className={`${primaryBtn} gap-1.5 max-md:h-11`}>{t.payLink}<ArrowUpRight size={16} strokeWidth={1.5} /></a>
            : <p className="whitespace-pre-line break-words text-[15px]">{note}</p>}
          <p className="text-[14px] text-ink-2">{fill(t.reference, { slug })}</p>
        </div>
      )}
    </section>
  );
}
