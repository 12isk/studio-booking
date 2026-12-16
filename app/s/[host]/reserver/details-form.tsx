"use client";
import { useActionState, useState, type ReactNode } from "react";
import { createHold, type HoldState } from "./actions";
import type { Dictionary } from "@/lib/i18n/fr";
import { formatMoney, type Currency } from "@/lib/money";
import { deposit } from "@/lib/pricing";
import { SessionTicket } from "@/components/session-ticket";
import { RecDot } from "@/components/logo";

type Props = {
  t: Dictionary["booking"];
  locale: "fr" | "en";
  hidden: { roomId: string; offeringId: string; date: string; start: string; minutes?: number };
  ticket: { room: string; sub: string; date: string; time: string };
  pricing: { baseMinor: number; depositPercent: number; currency: Currency; addons: { id: string; name: string; priceLabel: string; amountMinor: number }[] };
  holdMinutes: number;
  changeLinks: ReactNode;
};

const input =
  "h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-[16px] text-ink placeholder:text-ink-3 transition-colors duration-150 ease-studio focus-visible:border-ink focus-visible:outline-none";
const label = "mb-1.5 block text-[13px] text-ink-2";
const heading = "mb-3 text-[13px] text-ink-3";

export function DetailsForm({ t, locale, hidden, ticket, pricing, holdMinutes, changeLinks }: Props) {
  const [state, action, pending] = useActionState<HoldState, FormData>(createHold, { status: "idle" });
  const [picked, setPicked] = useState<string[]>([]);
  const money = (m: number, c: Currency = pricing.currency) => formatMoney(m, c, locale);

  if (state.status === "held") {
    return (
      <div className="mt-8">
        <SessionTicket
          label={<><RecDot />{t.heldFor.replace("{minutes}", String(holdMinutes))}</>}
          corner={state.reference}
          {...ticket}
          amountLabel={t.depositNow}
          amount={money(state.depositMinor, state.currency)}
          side={<>{t.total}<p className="timecode mt-1 text-[15px] text-[#ededed]">{money(state.totalMinor, state.currency)}</p></>}
        />
        <h2 className="mt-8 text-[24px] font-medium tracking-[-0.01em]">{t.heldTitle}</h2>
        <p className="mt-2 text-[15px] text-ink-2">{t.heldBody.replace("{minutes}", String(holdMinutes))}</p>
      </div>
    );
  }

  const total = pricing.baseMinor + pricing.addons.filter((a) => picked.includes(a.id)).reduce((s, a) => s + a.amountMinor, 0);
  const due = deposit(total, pricing.depositPercent, pricing.currency);

  return (
    <form action={action} className="mt-8">
      {Object.entries(hidden).map(([k, v]) => v !== undefined && <input key={k} type="hidden" name={k} value={String(v)} />)}

      <SessionTicket
        label={t.session}
        {...ticket}
        amountLabel={`${t.depositNow} · ${pricing.depositPercent} %`}
        amount={money(due)}
        side={<>{t.total}<p className="timecode mt-1 text-[15px] text-[#ededed]">{money(total)}</p></>}
      />
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2"><span className="text-ink-3">{t.change}</span>{changeLinks}</div>

      {pricing.addons.length > 0 && (
        <fieldset className="mt-10">
          <legend className={heading}>{t.addons}</legend>
          <div className="divide-y divide-line rounded-xl border border-line">
            {pricing.addons.map((a) => (
              <label key={a.id} className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-3 text-[15px]">
                <input
                  type="checkbox" name="addonIds" value={a.id} className="size-4 accent-[var(--brand)]"
                  onChange={(e) => setPicked((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))}
                />
                <span className="flex-1">{a.name}</span>
                <span className="timecode text-[13px] text-ink-2">{a.priceLabel}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset className="mt-10 space-y-4">
        <legend className={heading}>{t.details}</legend>
        <div>
          <label htmlFor="name" className={label}>{t.name}</label>
          <input id="name" name="name" required minLength={2} maxLength={80} autoComplete="name" className={input} />
        </div>
        <div>
          <label htmlFor="phone" className={label}>{t.phone}</label>
          <input id="phone" name="phone" type="tel" required autoComplete="tel" inputMode="tel" className={input} />
        </div>
        <div>
          <label htmlFor="email" className={label}>{t.email}</label>
          <input id="email" name="email" type="email" required autoComplete="email" className={input} />
        </div>
        <div>
          <label htmlFor="note" className={label}>{t.note}</label>
          <textarea id="note" name="note" rows={3} maxLength={500} className={`${input} h-auto py-2`} />
        </div>
      </fieldset>

      {state.status === "error" && <p role="alert" className="mt-4 text-[14px] text-rec-ink">{t.errors[state.error]}</p>}
      <button
        disabled={pending}
        className="mt-6 h-12 w-full rounded-lg bg-brand text-[16px] font-medium text-brand-fg transition-[opacity,transform] duration-150 ease-studio hover:opacity-90 active:scale-[0.99] disabled:opacity-60"
      >
        {t.submit}
      </button>
    </form>
  );
}
