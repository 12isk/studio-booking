"use client";
import Link from "next/link";
import type { CSSProperties } from "react";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { createHold, type HoldState } from "./actions";
import type { Dictionary } from "@/lib/i18n/fr";
import { formatMoney, type Currency } from "@/lib/money";
import { deposit } from "@/lib/pricing";
import { SessionTicket } from "@/components/session-ticket";
import { RecDot } from "@/components/logo";
import { pillCls } from "@/components/studio-header";
import { SubmitButton } from "@/components/pending";
import { leaveForCheckout } from "@/lib/checkout-return";
import { deadlineLabel, holdLabel } from "@/lib/format";
import type { ManualInstruction } from "@/lib/payments/manual";

type Props = {
  t: Dictionary["booking"];
  legal: Dictionary["legal"];
  locale: "fr" | "en";
  hidden: { roomId: string; offeringId: string; date: string; start: string; minutes?: number };
  ticket: { room: string; sub: string; date: string; time: string };
  pricing: { baseMinor: number; depositPercent: number; currency: Currency; addons: { id: string; name: string; priceLabel: string; amountMinor: number }[] };
  holdMinutes: number;
  timeZone: string;
  changeLinks: ReactNode[];
};

const input =
  "h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-[16px] text-ink placeholder:text-ink-3 transition-colors duration-150 ease-studio focus-visible:border-ink focus-visible:outline-none";
const label = "mb-1.5 block text-[14px] text-ink-2";
const heading = "mb-3 text-[14px] text-ink-3";

export function DetailsForm({ t, legal, locale, hidden, ticket, pricing, holdMinutes, timeZone, changeLinks }: Props) {
  const [state, action] = useActionState<HoldState, FormData>(createHold, { status: "idle" });
  const typed = state.status === "error" ? state.typed : undefined;
  const [picked, setPicked] = useState<string[]>(typed?.addonIds ?? []);
  const checkoutUrl = state.status === "held" && state.deposit.kind === "redirect" ? state.deposit.redirectUrl : null;
  const returnPath = state.status === "held" ? state.returnPath : null;
  useEffect(() => { if (checkoutUrl && returnPath) leaveForCheckout(window, returnPath, checkoutUrl); }, [checkoutUrl, returnPath]);
  const money = (m: number, c: Currency = pricing.currency) => formatMoney(m, c, locale);

  if (state.status === "held") {
    const duration = holdLabel(holdMinutes, t);
    const instructions = state.deposit.kind === "instructions" ? state.deposit.instructions : null;
    const deadline = deadlineLabel(new Date(state.expiresAt), new Date(), timeZone, locale);
    return (
      <div className="mt-8">
        <div className="ticket-in">
        <SessionTicket
          label={<><RecDot />{instructions ? t.heldUntil.replace("{time}", deadline) : t.heldFor.replace("{duration}", duration)}</>}
          corner={state.reference}
          {...ticket}
          amountLabel={t.depositNow}
          amount={money(state.depositMinor, state.currency)}
          side={<>{t.total}<p className="timecode mt-1 text-[14px] text-[#ededed]">{money(state.totalMinor, state.currency)}</p></>}
        />
        </div>
        {instructions ? (
          <ManualDeposit
            t={t}
            amount={money(state.depositMinor, state.currency)}
            reference={state.reference}
            deadline={deadline}
            instructions={instructions}
            emailed={state.emailed}
          />
        ) : (
          <>
            <h2 style={{ "--i": 4 } as CSSProperties} className="rise mt-8 text-[22px] font-normal tracking-[-0.02em]">{t.heldTitle}</h2>
            <p style={{ "--i": 5 } as CSSProperties} className="rise mt-2 text-[14px] text-ink-2">{t.heldBody.replace("{duration}", duration)}</p>
            {checkoutUrl && (
              <p role="status" style={{ "--i": 6 } as CSSProperties} className="rise mt-6 text-[14px] text-ink-2">
                {t.redirecting}{" "}
                <a href={checkoutUrl} className="text-ink underline underline-offset-4">{t.redirectLink}</a>
              </p>
            )}
          </>
        )}
        <Link href="/mes-reservations" style={{ "--i": 8 } as CSSProperties}
          className="rise mt-8 inline-block text-[14px] text-ink-2 underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink hover:underline">
          {t.findBooking}
        </Link>
      </div>
    );
  }

  const total = pricing.baseMinor + pricing.addons.filter((a) => picked.includes(a.id)).reduce((s, a) => s + a.amountMinor, 0);
  const due = deposit(total, pricing.depositPercent, pricing.currency);

  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="mt-8">
      {Object.entries(hidden).map(([k, v]) => v !== undefined && <input key={k} type="hidden" name={k} value={String(v)} />)}

      <div className="ticket-in">
        <SessionTicket
          label={t.session}
          {...ticket}
          amountLabel={`${t.depositNow} · ${pricing.depositPercent} %`}
          // Keyed by value: when an option changes the price, the new figure rises in.
          amount={<span key={due} className="rise-in inline-block">{money(due)}</span>}
          side={<>{t.total}<p key={total} className="rise-in timecode mt-1 text-[14px] text-[#ededed]">{money(total)}</p></>}
        />
      </div>
      <div style={{ "--i": 6 } as CSSProperties} className="rise-in mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[14px] text-ink-2">
        <span className="text-ink-3">{t.change}</span>
        {changeLinks.map((link, i) => <span key={i} className="flex items-baseline gap-2 lowercase"><span aria-hidden="true" className="text-ink-3">·</span>{link}</span>)}
      </div>

      {pricing.addons.length > 0 && (
        <fieldset style={{ "--i": 8 } as CSSProperties} className="rise-in mt-10">
          <legend className={heading}>{t.addons}</legend>
          <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
            {pricing.addons.map((a) => (
              <label key={a.id} className="flex min-h-12 cursor-pointer items-center gap-3 px-4 py-3 text-[14px] transition-colors duration-150 ease-studio hover:bg-raised">
                <input
                  type="checkbox" name="addonIds" value={a.id} defaultChecked={typed?.addonIds.includes(a.id)} className="size-4 accent-[var(--brand-line)]"
                  onChange={(e) => setPicked((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))}
                />
                <span className="flex-1">{a.name}</span>
                <span className="timecode text-[14px] text-ink-2">{a.priceLabel}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset style={{ "--i": 10 } as CSSProperties} className="rise-in mt-10 space-y-4">
        <legend className={heading}>{t.details}</legend>
        <div>
          <label htmlFor="name" className={label}>{t.name}</label>
          <input id="name" name="name" required minLength={2} maxLength={80} defaultValue={typed?.name} autoComplete="name" className={input} />
        </div>
        <div>
          <label htmlFor="phone" className={label}>{t.phone}</label>
          <input id="phone" name="phone" type="tel" defaultValue={typed?.phone} required autoComplete="tel" inputMode="tel" className={input} />
        </div>
        <div>
          <label htmlFor="email" className={label}>{t.email}</label>
          <input id="email" name="email" type="email" defaultValue={typed?.email} required autoComplete="email" className={input} />
        </div>
        <div>
          <label htmlFor="note" className={label}>{t.note}</label>
          <textarea id="note" name="note" rows={3} maxLength={500} defaultValue={typed?.note} className={`${input} h-auto py-2`} />
        </div>
      </fieldset>

      {state.status === "error" && <p role="alert" className="mt-4 text-[14px] text-rec-ink">{t.errors[state.error]}</p>}
      <SubmitButton
        className={`${pillCls} mt-6 h-12 w-full text-[14px]`}
      >
        {t.submit}
      </SubmitButton>
      {/* A new tab: what the guest typed stays. */}
      <p className="mt-4 text-[14px] text-ink-3">
        {legal.booking}{" "}
        <a href="/confidentialite" target="_blank" className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink">{legal.privacy}</a>
      </p>
    </form>
  );
}

/** What the guest does next when the studio takes deposits by hand: who to pay, how much, with which reference. */
function ManualDeposit({ t, amount, reference, deadline, instructions, emailed }: {
  t: Dictionary["booking"]; amount: string; reference: string; deadline: string; instructions: ManualInstruction[]; emailed: boolean;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (value: string) => {
    navigator.clipboard?.writeText(value).then(() => setCopied(value), () => {});
  };
  const body = t.manualBody.split(/(\{amount\}|\{deadline\}|\{reference\})/).map((part, i) =>
    part === "{amount}" ? <strong key={i} className="timecode font-medium text-ink">{amount}</strong>
    : part === "{deadline}" ? <strong key={i} className="font-medium text-ink">{deadline}</strong>
    : part === "{reference}" ? <strong key={i} className="timecode font-medium text-ink">{reference}</strong>
    : part,
  );
  return (
    <section className="mt-8">
      <h2 style={{ "--i": 4 } as CSSProperties} className="rise text-[22px] font-normal tracking-[-0.02em]">{t.manualTitle}</h2>
      <p style={{ "--i": 5 } as CSSProperties} className="rise mt-2 text-[14px] leading-relaxed text-ink-2">{body}</p>

      <h3 style={{ "--i": 6 } as CSSProperties} className="rise-in mt-6 mb-3 text-[14px] text-ink-3">{t.payTo}</h3>
      <ul className="space-y-2">
        {instructions.map((m, i) => (
          <li key={`${m.method}-${m.number}`} style={{ "--i": 7 + i } as CSSProperties}
              className="rise-in flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3">
            <div className="min-w-0">
              <p className="text-[14px] text-ink">{t.methods[m.method]}</p>
              <p className="timecode mt-0.5 break-all text-[18px] text-ink">{m.number}</p>
              {m.holder && <p className="mt-0.5 text-[12px] text-ink-3">{m.holder}</p>}
            </div>
            {m.method !== "cash" && (
              <button type="button" onClick={() => copy(m.number)}
                className="h-9 shrink-0 rounded-lg border border-line px-3 text-[14px] text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised">
                {copied === m.number ? t.copied : t.copy}
              </button>
            )}
          </li>
        ))}
      </ul>

      <ol style={{ "--i": 8 + instructions.length } as CSSProperties} className="rise-in mt-6 space-y-1.5 text-[14px] text-ink-2">
        {t.manualSteps.map((step, i) => (
          <li key={step} className="flex gap-3"><span className="timecode text-ink-3">{String(i + 1).padStart(2, "0")}</span>{step}</li>
        ))}
      </ol>
      {emailed && <p className="mt-6 text-[12px] text-ink-3">{t.emailSent}</p>}
    </section>
  );
}
