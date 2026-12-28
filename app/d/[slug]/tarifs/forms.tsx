"use client";
import { useActionState, useState } from "react";
import { saveAddon, saveOffering, type PriceState } from "./actions";
import { inputCls, labelCls, primaryBtn } from "@/components/form-bits";
import { SubmitButton } from "@/components/pending";
import { fr } from "@/lib/i18n/fr";

const t = fr.prices;
type Kind = "hourly" | "block" | "service";

export type OfferingValues = {
  id?: string; name: string; kind: Kind; price: number | ""; hours: number | ""; minHours: number | ""; maxHours: number | "";
  roomId: string; description: string;
};
const blank: OfferingValues = { name: "", kind: "hourly", price: "", hours: "", minHours: "", maxHours: "", roomId: "", description: "" };

function Field({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return <label className={`block ${className}`}><span className={labelCls}>{label}</span>{children}</label>;
}

function Message({ state }: { state: PriceState }) {
  if (state.status === "saved") return <p className="text-[13px] text-ink-2">{t.saved}</p>;
  if (state.status === "error") return <p role="alert" className="text-[13px] text-rec-ink">{t[state.message ?? "failed"]}</p>;
  return null;
}

export function OfferingForm({ slug, rooms, currencyLabel, initial = blank, sort = 0 }: {
  slug: string; rooms: { id: string; name: string }[]; currencyLabel: string; initial?: OfferingValues; sort?: number;
}) {
  const [state, action] = useActionState<PriceState, FormData>(saveOffering.bind(null, slug), { status: "idle" });
  const [kind, setKind] = useState<Kind>(initial.kind);
  const isNew = !initial.id;
  return (
    // A new-service form empties after each save (key changes); an edit form, or a refused one, keeps its values.
    <form key={isNew ? state.at : undefined} action={action} onReset={(e) => e.preventDefault()} className="grid grid-cols-2 gap-4">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      {isNew && <input type="hidden" name="sort" value={sort} />}
      <Field label={t.name} className="col-span-2"><input name="name" required minLength={2} maxLength={80} defaultValue={initial.name} className={inputCls} /></Field>
      <Field label={t.kind} className="col-span-2 sm:col-span-1">
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)} className={inputCls}>
          {(["hourly", "block", "service"] as const).map((k) => <option key={k} value={k}>{t.kinds[k]}</option>)}
        </select>
      </Field>
      <Field label={`${t.price} (${currencyLabel}${kind === "hourly" ? " / h" : ""})`} className="col-span-2 sm:col-span-1">
        <input name="price" type="number" required min={0} step="any" inputMode="decimal" defaultValue={initial.price} className={`${inputCls} timecode`} />
      </Field>
      <p className="col-span-2 -mt-2 text-[12px] text-ink-3">{t.kindHelp[kind]}</p>
      {kind === "hourly" ? (
        <>
          <Field label={t.minHours}><input name="minHours" type="number" min={0.25} max={24} step={0.25} defaultValue={initial.minHours} className={`${inputCls} timecode`} /></Field>
          <Field label={t.maxHours}><input name="maxHours" type="number" min={0.25} max={24} step={0.25} defaultValue={initial.maxHours} className={`${inputCls} timecode`} /></Field>
        </>
      ) : (
        <Field label={t.hours} className="col-span-2 sm:col-span-1"><input name="hours" type="number" required min={0.25} max={24} step={0.25} defaultValue={initial.hours} className={`${inputCls} timecode`} /></Field>
      )}
      <Field label={t.room} className={kind === "hourly" ? "col-span-2" : "col-span-2 sm:col-span-1"}>
        <select name="roomId" defaultValue={initial.roomId} className={inputCls}>
          <option value="">{t.anyRoom}</option>
          {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </select>
      </Field>
      <Field label={t.description} className="col-span-2"><input name="description" maxLength={240} defaultValue={initial.description} className={inputCls} /></Field>
      <div className="col-span-2 flex items-center gap-4">
        <SubmitButton className={primaryBtn}>{isNew ? t.add : t.save}</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}

// Starting points for the setup. The price is always left to the studio.
const PRESETS: { id: keyof typeof t.presets; values: OfferingValues }[] = [
  { id: "hourly", values: { ...blank, name: t.presetNames.hourly, kind: "hourly", minHours: 1 } },
  { id: "block", values: { ...blank, name: t.presetNames.block, kind: "block", hours: 4 } },
  { id: "service", values: { ...blank, kind: "service", hours: 1 } },
];

export function NewOffering({ presets, ...props }: { slug: string; rooms: { id: string; name: string }[]; currencyLabel: string; sort: number; presets: boolean }) {
  const [preset, setPreset] = useState<(typeof PRESETS)[number] | null>(null);
  return (
    <>
      {presets && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" aria-pressed={preset?.id === p.id} onClick={() => setPreset(p)}
              className="h-11 rounded-full border border-line-strong px-4 text-[14px] transition-colors duration-150 ease-studio hover:bg-raised aria-pressed:border-ink">
              {t.presets[p.id]}
            </button>
          ))}
        </div>
      )}
      <OfferingForm key={preset?.id} {...props} initial={preset?.values} />
    </>
  );
}

export function AddonForm({ slug, currencyLabel, initial }: {
  slug: string; currencyLabel: string; initial?: { id: string; name: string; price: number; perHour: boolean };
}) {
  const [state, action] = useActionState<PriceState, FormData>(saveAddon.bind(null, slug), { status: "idle" });
  return (
    <form key={initial ? undefined : state.at} action={action} onReset={(e) => e.preventDefault()} className="grid grid-cols-2 gap-4">
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <Field label={t.name} className="col-span-2 sm:col-span-1"><input name="name" required minLength={2} maxLength={80} defaultValue={initial?.name} className={inputCls} /></Field>
      <Field label={`${t.price} (${currencyLabel})`} className="col-span-2 sm:col-span-1">
        <input name="price" type="number" required min={0} step="any" inputMode="decimal" defaultValue={initial?.price} className={`${inputCls} timecode`} />
      </Field>
      <label className="col-span-2 flex items-center gap-2 text-[14px] text-ink-2">
        <input type="checkbox" name="perHour" defaultChecked={initial?.perHour ?? true} className="size-4 accent-[var(--ink)]" />
        {t.perHour}
      </label>
      <div className="col-span-2 flex items-center gap-4">
        <SubmitButton className={primaryBtn}>{initial ? t.save : t.addAddon}</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}
