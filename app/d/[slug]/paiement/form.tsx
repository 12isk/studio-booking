"use client";
import { useActionState, useState } from "react";
import { Plus, X } from "lucide-react";
import { saveManualPayment, type PaymentState } from "./actions";
import { inputCls, labelCls, primaryBtn } from "@/components/form-bits";
import { SubmitButton } from "@/components/pending";
import { HOLD_CHOICES, MANUAL_METHODS, type ManualInstruction, type ManualMethod } from "@/lib/payments/manual";
import { fr } from "@/lib/i18n/fr";

const t = fr.payment;
type Row = { key: number; method: ManualMethod; number: string; holder: string };
const holdText = (m: number) => `${m / 60} h`;

export function PaymentForm({ slug, initial, holdMinutes }: { slug: string; initial: ManualInstruction[]; holdMinutes: number }) {
  const [state, action] = useActionState<PaymentState, FormData>(saveManualPayment.bind(null, slug), { status: "idle" });
  const [rows, setRows] = useState<Row[]>(() =>
    (initial.length ? initial : [{ method: "wave" as const, number: "" }]).map((r, i) => ({ key: i, method: r.method, number: r.number, holder: r.holder ?? "" })),
  );
  const add = () => setRows((rs) => [...rs, { key: Math.max(0, ...rs.map((r) => r.key)) + 1, method: "orange_money", number: "", holder: "" }]);
  const remove = (key: number) => setRows((rs) => rs.filter((r) => r.key !== key));

  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="space-y-8">
      <fieldset>
        <legend className="mb-3 text-[13px] text-ink-3">{t.methods}</legend>
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-xl border border-line bg-surface p-3 sm:grid-cols-[160px_minmax(0,1fr)_minmax(0,1fr)_auto]">
              <label className="col-span-2 block sm:col-span-1"><span className={labelCls}>{t.method}</span>
                <select name="method" defaultValue={r.method} className={inputCls}>
                  {MANUAL_METHODS.map((m) => <option key={m} value={m}>{fr.booking.methods[m]}</option>)}
                </select>
              </label>
              <label className="col-span-2 block sm:col-span-1"><span className={labelCls}>{t.number}</span>
                <input name="number" defaultValue={r.number} maxLength={40} className={`${inputCls} timecode`} />
              </label>
              <label className="block"><span className={labelCls}>{t.holder}</span>
                <input name="holder" defaultValue={r.holder} maxLength={80} className={inputCls} />
              </label>
              <button type="button" onClick={() => remove(r.key)} disabled={rows.length === 1} aria-label={t.remove}
                className="mt-6 flex h-10 w-10 items-center justify-center self-start rounded-lg text-ink-3 transition-colors duration-150 ease-studio hover:bg-raised hover:text-ink disabled:opacity-30">
                <X size={16} strokeWidth={1.5} />
              </button>
            </li>
          ))}
        </ul>
        {rows.length < 5 && (
          <button type="button" onClick={add} className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg px-2 text-[14px] text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised hover:text-ink">
            <Plus size={16} strokeWidth={1.5} />{t.add}
          </button>
        )}
      </fieldset>

      <label className="block max-w-xs"><span className={labelCls}>{t.hold}</span>
        <select name="holdMinutes" defaultValue={String(holdMinutes)} className={inputCls}>
          {HOLD_CHOICES.map((m) => <option key={m} value={m}>{holdText(m)}</option>)}
        </select>
        <span className="mt-1.5 block text-[13px] text-ink-3">{t.holdHint}</span>
      </label>

      <div className="flex items-center gap-4">
        <SubmitButton className={primaryBtn}>{t.save}</SubmitButton>
        {state.status === "saved" && <p className="text-[13px] text-ink-2">{t.saved}</p>}
        {state.status === "error" && <p role="alert" className="text-[13px] text-rec-ink">{t.errors[state.message ?? "failed"]}</p>}
      </div>
    </form>
  );
}
