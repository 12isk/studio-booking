import { PaymentList } from "@/components/payment-list";
import { requireAdmin, type AdminStudio } from "@/lib/admin";
import { readPayments } from "@/lib/billing";
import { billingState, firstDue } from "@/lib/billing-rules";
import { dateLabel } from "@/lib/format";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { formatMoney, MINOR_PER_UNIT } from "@/lib/money";
import { localDateOf } from "@/lib/time";
import { PaidForm, PriceForm } from "./billing-form";

const t = fr.billing;

/** What the studio pays the platform. While a card pays, Stripe decides: no form. */
export async function Billing({ studio: s }: { studio: AdminStudio }) {
  const { supabase } = await requireAdmin();
  const b = s.billing;
  const payments = await readPayments(supabase, s.id);
  const now = new Date();
  const state = billingState(b, now);
  const overdue = b.due !== null && b.due <= now && state !== "ok";
  const day = b.due && dateLabel(b.due, s.timezone);
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-[14px] font-medium">{t.title}</h3>
        <p className="mt-1.5 text-[14px] text-ink-2">
          {!s.wentLiveAt ? t.admin.notYet : b.priceMinor === null ? t.free : (
            <>
              <span className="timecode text-ink">{fill(t.perMonth, { amount: formatMoney(b.priceMinor, s.currency) })}</span>
              {" · "}
              {overdue ? <span className="text-rec-ink">{fill(t.late, { date: day! })}</span> : `${t.next} : ${day}`}
            </>
          )}
        </p>
        {state === "blocked" && <p className="mt-1.5 text-[14px] text-rec-ink">{t.admin.blocked}</p>}
        {b.card && <p className="mt-1.5 text-[14px] text-ink-2">{t.admin.byCard}</p>}
      </div>
      {s.wentLiveAt && !b.card && (
        <div className="flex flex-col gap-3">
          {b.priceMinor !== null && b.due && <PaidForm slug={s.slug} currency={s.currency} priceMinor={b.priceMinor} due={b.due.toISOString()} />}
          <PriceForm slug={s.slug} currency={s.currency} today={localDateOf(now, s.timezone)}
            price={b.priceMinor === null ? "" : String(b.priceMinor / MINOR_PER_UNIT[s.currency]).replace(".", ",")}
            due={b.priceMinor !== null && b.due ? localDateOf(b.due, s.timezone) : firstDue(s.wentLiveAt, now, s.timezone)} />
        </div>
      )}
      {payments.length > 0 && <PaymentList payments={payments} timezone={s.timezone} />}
    </section>
  );
}
