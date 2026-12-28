"use client";
import { useActionState, useState } from "react";
import { createBlock, createManualBooking, type FormState } from "./actions";
import { inputCls, labelCls, primaryBtn } from "@/components/form-bits";
import { SubmitButton } from "@/components/pending";
import { fr } from "@/lib/i18n/fr";
import { formatMoney, MINOR_PER_UNIT, type Currency } from "@/lib/money";

const t = fr.cal;
type Room = { id: string; name: string };

function Message({ state }: { state: FormState }) {
  if (state.status === "saved") return <p className="text-[13px] text-ink-2">{t.saved} {state.reference && <span className="timecode text-ink">{state.reference}</span>}</p>;
  if (state.status === "error") return <p role="alert" className="text-[13px] text-rec-ink">{state.message === "phone" ? fr.booking.errors.phone : t[state.message ?? "failed"]}</p>;
  return null;
}

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return <label className={`block ${className}`}><span className={labelCls}>{label}</span>{children}</label>;
}

type ManualAddon = { id: string; name: string; priceLabel: string; amountMinor: number };

/** Step 3 of the staff flow: extras, a total computed from the service (editable), the client. */
export function ManualBookingForm(props: {
  slug: string; currency: Currency; currencyLabel: string; baseMinor: number; addons: ManualAddon[];
  hidden: { roomId: string; offeringId: string; start: string; end: string };
}) {
  const { slug, currency, currencyLabel, baseMinor, addons, hidden } = props;
  const [state, action] = useActionState<FormState, FormData>(createManualBooking.bind(null, slug), { status: "idle" });
  const [picked, setPicked] = useState<string[]>([]);
  const [override, setOverride] = useState<string | null>(null); // null = follow the computed total
  const computedMinor = baseMinor + addons.filter((a) => picked.includes(a.id)).reduce((s, a) => s + a.amountMinor, 0);
  const computedMajor = String(computedMinor / MINOR_PER_UNIT[currency]);

  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="grid grid-cols-2 gap-4">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}

      {addons.length > 0 && (
        <fieldset className="col-span-2">
          <legend className={labelCls}>{t.extras}</legend>
          <div className="divide-y divide-line rounded-xl border border-line">
            {addons.map((a) => (
              <label key={a.id} className="flex min-h-11 cursor-pointer items-center gap-3 px-4 py-2 text-[14px] hover:bg-raised">
                <input type="checkbox" name="addonIds" value={a.id} checked={picked.includes(a.id)}
                  onChange={(e) => setPicked((p) => e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id))}
                  className="size-4 accent-[var(--color-ink)]" />
                <span className="flex-1">{a.name}</span>
                <span className="timecode text-[13px] text-ink-2">{a.priceLabel}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="col-span-2">
        <span className={labelCls}>{`${t.price} (${currencyLabel})`}</span>
        <div className="flex items-center gap-3">
          {/* Empty field on submit = the server recomputes the price; a value = staff override. */}
          <input type="hidden" name="price" value={override ?? ""} />
          <input aria-label={t.price} type="number" min={0} step="any" inputMode="decimal"
            value={override ?? computedMajor} onChange={(e) => setOverride(e.target.value)}
            className={`${inputCls} timecode w-44 text-[15px] font-medium`} />
          {override !== null && override !== computedMajor ? (
            <button type="button" onClick={() => setOverride(null)} className="text-[13px] text-ink-2 underline-offset-4 hover:text-ink hover:underline">
              {t.resetPrice} · <span className="timecode">{formatMoney(computedMinor, currency, "fr")}</span>
            </button>
          ) : (
            <span className="text-[13px] text-ink-3">{t.computedPrice} · {t.priceHint}</span>
          )}
        </div>
      </div>

      <Field label={fr.booking.name} className="col-span-2"><input name="name" required minLength={2} autoComplete="off" className={inputCls} /></Field>
      <Field label={fr.booking.phone} className="col-span-2 sm:col-span-1"><input name="phone" type="tel" required className={inputCls} /></Field>
      <Field label={fr.booking.email} className="col-span-2 sm:col-span-1"><input name="email" type="email" className={inputCls} /></Field>
      <Field label={t.status} className="col-span-2 sm:col-span-1">
        <select name="status" className={inputCls}><option value="confirmed">{t.confirmed}</option><option value="pending_approval">{t.pending_approval}</option></select>
      </Field>
      <Field label={t.note} className="col-span-2"><textarea name="note" rows={2} maxLength={500} className={`${inputCls} h-auto py-2`} /></Field>
      <div className="col-span-2 flex items-center gap-4">
        <SubmitButton className={primaryBtn}>{t.save}</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}

export function BlockForm({ slug, rooms, today }: { slug: string; rooms: Room[]; today: string }) {
  const [state, action] = useActionState<FormState, FormData>(createBlock.bind(null, slug), { status: "idle" });
  return (
    <form action={action} className="grid max-w-[640px] grid-cols-2 gap-4">
      <Field label={t.room} className="col-span-2 sm:col-span-1">
        <select name="roomId" className={inputCls}><option value="">{t.allRooms}</option>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
      </Field>
      <Field label={t.date} className="col-span-2 sm:col-span-1"><input name="date" type="date" required defaultValue={today} className={inputCls} /></Field>
      <Field label={t.start}><input name="start" type="time" required step={900} defaultValue="10:00" className={`${inputCls} timecode`} /></Field>
      <Field label={t.end}><input name="end" type="time" required step={900} defaultValue="12:00" className={`${inputCls} timecode`} /></Field>
      <Field label={t.reason} className="col-span-2"><input name="reason" maxLength={120} className={inputCls} /></Field>
      <div className="col-span-2 flex items-center gap-4">
        <SubmitButton className={primaryBtn}>{t.add}</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}
