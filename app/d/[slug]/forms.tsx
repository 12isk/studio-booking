"use client";
import { useActionState } from "react";
import { createBlock, createManualBooking, type FormState } from "./actions";
import { inputCls, labelCls, primaryBtn } from "@/components/form-bits";
import { fr } from "@/lib/i18n/fr";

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

export function ManualBookingForm({ slug, rooms, today, currencyLabel }: { slug: string; rooms: Room[]; today: string; currencyLabel: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createManualBooking.bind(null, slug), { status: "idle" });
  return (
    <form action={action} className="grid max-w-[640px] grid-cols-2 gap-4">
      <Field label={t.room} className="col-span-2 sm:col-span-1">
        <select name="roomId" required className={inputCls}>{rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
      </Field>
      <Field label={t.date} className="col-span-2 sm:col-span-1"><input name="date" type="date" required defaultValue={today} className={inputCls} /></Field>
      <Field label={t.start}><input name="start" type="time" required step={900} defaultValue="14:00" className={`${inputCls} timecode`} /></Field>
      <Field label={t.end}><input name="end" type="time" required step={900} defaultValue="18:00" className={`${inputCls} timecode`} /></Field>
      <Field label={fr.booking.name} className="col-span-2"><input name="name" required minLength={2} className={inputCls} /></Field>
      <Field label={fr.booking.phone} className="col-span-2 sm:col-span-1"><input name="phone" type="tel" required className={inputCls} /></Field>
      <Field label={fr.booking.email} className="col-span-2 sm:col-span-1"><input name="email" type="email" className={inputCls} /></Field>
      <Field label={t.status} className="col-span-2 sm:col-span-1">
        <select name="status" className={inputCls}><option value="confirmed">{t.confirmed}</option><option value="pending_approval">{t.pending_approval}</option></select>
      </Field>
      <Field label={`${t.price} (${currencyLabel})`} className="col-span-2 sm:col-span-1"><input name="price" type="number" min={0} step="any" inputMode="decimal" className={`${inputCls} timecode`} /></Field>
      <Field label={fr.booking.note} className="col-span-2"><textarea name="note" rows={2} maxLength={500} className={`${inputCls} h-auto py-2`} /></Field>
      <div className="col-span-2 flex items-center gap-4">
        <button disabled={pending} className={primaryBtn}>{t.save}</button>
        <Message state={state} />
      </div>
    </form>
  );
}

export function BlockForm({ slug, rooms, today }: { slug: string; rooms: Room[]; today: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createBlock.bind(null, slug), { status: "idle" });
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
        <button disabled={pending} className={primaryBtn}>{t.add}</button>
        <Message state={state} />
      </div>
    </form>
  );
}
