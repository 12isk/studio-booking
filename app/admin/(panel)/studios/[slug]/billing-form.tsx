"use client";
import { useActionState, useId, useState } from "react";
import { inputCls, labelCls, primaryBtn } from "@/components/form-bits";
import { SubmitButton } from "@/components/pending";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { currencyLabel, formatMoney, type Currency } from "@/lib/money";
import { markPaid, setPrice, type BillingFormState } from "./billing-actions";

const t = fr.billing.admin;
const summary = "inline-flex h-10 max-md:h-11 cursor-pointer list-none items-center rounded-lg border border-line-strong px-4 text-[14px] font-medium transition-colors duration-150 ease-studio hover:bg-raised [&::-webkit-details-marker]:hidden";
const card = "mt-3 max-w-[560px] space-y-4 rounded-xl border border-line bg-surface p-4";
const input = `${inputCls} max-md:h-11`;
const METHODS = ["wave", "orange_money", "mtn_momo", "moov_money", "bank_transfer", "cash"] as const;

function Answer({ state }: { state: BillingFormState }) {
  if (state.error) return <p role="alert" className="text-[13px] text-rec-ink">{t.errors[state.error]}</p>;
  return state.done ? <p role="status" className="text-[13px] text-ink-2">{t.done[state.done]}</p> : null;
}

/** `price` and `due` are what the form starts with; `today` is the first day that can be chosen. */
export function PriceForm({ slug, currency, price, due, today }: { slug: string; currency: Currency; price: string; due: string; today: string }) {
  const [state, action] = useActionState<BillingFormState, FormData>(setPrice.bind(null, slug), {});
  const id = useId();
  return (
    <div className="space-y-3">
      <details key={`${price}/${due}`}>
        <summary className={summary}>{t.edit}</summary>
        <form action={action} onReset={(e) => e.preventDefault()} className={card}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-p`} className={labelCls}>{fill(t.amount, { currency: currencyLabel(currency) })}</label>
              <input id={`${id}-p`} name="price" inputMode="decimal" autoComplete="off" defaultValue={state.typed?.price ?? price} aria-describedby={`${id}-h`} className={`${input} timecode`} />
              <p id={`${id}-h`} className="mt-1.5 text-[13px] text-ink-3">{t.amountHint}</p>
            </div>
            <div>
              <label htmlFor={`${id}-d`} className={labelCls}>{t.due}</label>
              <input id={`${id}-d`} name="due" type="date" min={due < today ? due : today} defaultValue={state.typed?.due ?? due} className={`${input} timecode`} />
            </div>
          </div>
          <SubmitButton className={`${primaryBtn} max-md:h-11`}>{t.save}</SubmitButton>
        </form>
      </details>
      <Answer state={state} />
    </div>
  );
}

/** `due` goes back unchanged: the database refuses the payment if the date moved since (double click, old tab). */
export function PaidForm({ slug, currency, priceMinor, due }: { slug: string; currency: Currency; priceMinor: number; due: string }) {
  const [state, action] = useActionState<BillingFormState, FormData>(markPaid.bind(null, slug), {});
  const [months, setMonths] = useState(1);
  const id = useId();
  return (
    <div className="space-y-3">
      <details key={due}>
        <summary className={summary}>{t.pay}</summary>
        <form action={action} onReset={(e) => e.preventDefault()} className={card}>
          <input type="hidden" name="due" value={due} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-m`} className={labelCls}>{t.months}</label>
              <select id={`${id}-m`} name="months" value={months} onChange={(e) => setMonths(Number(e.target.value))} className={`${input} timecode`}>
                {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={`${id}-w`} className={labelCls}>{t.method}</label>
              <select id={`${id}-w`} name="method" defaultValue={state.typed?.method ?? (currency === "XOF" ? "wave" : "bank_transfer")} className={input}>
                {METHODS.map((m) => <option key={m} value={m}>{fr.billing.methods[m]}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor={`${id}-r`} className={labelCls}>{t.ref}</label>
            <input id={`${id}-r`} name="reference" maxLength={120} autoComplete="off" defaultValue={state.typed?.reference} className={input} />
          </div>
          <p className="text-[14px]">{fill(t.total, { amount: formatMoney(priceMinor * months, currency) })}</p>
          <SubmitButton className={`${primaryBtn} max-md:h-11`}>{t.confirm}</SubmitButton>
        </form>
      </details>
      <Answer state={state} />
    </div>
  );
}
