"use client";
import { useActionState, useId } from "react";
import { CopyLink } from "@/components/copy-link";
import { inputCls, labelCls, primaryBtn } from "@/components/form-bits";
import { fr } from "@/lib/i18n/fr";
import { cancelCode, createCode, type CancelState, type CreateState } from "./actions";

const t = fr.admin.codesPage;
const small = "h-9 max-md:h-11 rounded-lg px-3 text-[13px]";

export function CreateCode() {
  const [state, action, pending] = useActionState<CreateState, FormData>(createCode, {});
  const id = useId();
  return (
    <div className="space-y-6">
      {state.code && (
        <section role="status" className="rounded-2xl border border-line bg-surface p-4">
          <label htmlFor="new-code" className={labelCls}>{t.created}</label>
          <div className="flex items-center gap-3">
            <input id="new-code" readOnly value={state.code} className="timecode h-9 max-md:h-11 min-w-0 flex-1 rounded-lg border border-line bg-raised px-3 text-[15px]" />
            <CopyLink value={state.code} label={t.copy} copiedLabel={t.copied} inputId="new-code" />
          </div>
        </section>
      )}
      {/* The key empties the note once a code is made; a refused one keeps what was typed. */}
      <form key={state.at} action={action} onReset={(e) => e.preventDefault()} className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <label htmlFor={id} className={labelCls}>{t.note}</label>
          <input id={id} name="note" maxLength={120} autoComplete="off" placeholder={t.noteHint} className={`${inputCls} max-md:h-11`} />
        </div>
        <button disabled={pending} className={`${primaryBtn} max-md:h-11`}>{t.create}</button>
        {state.error && <p role="alert" className="w-full text-[13px] text-rec-ink">{t.errors[state.error]}</p>}
      </form>
    </div>
  );
}

export function CancelCode({ id, name }: { id: string; name: string }) {
  const [state, action, pending] = useActionState<CancelState, FormData>(cancelCode, {});
  return (
    <details>
      <summary aria-label={`${t.cancel} ${name}`} className={`${small} -ml-3 inline-flex cursor-pointer list-none items-center text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised hover:text-ink [&::-webkit-details-marker]:hidden`}>{t.cancel}</summary>
      <form action={action} className="mt-2 space-y-3 rounded-lg bg-raised p-4">
        <input type="hidden" name="id" value={id} />
        <p className="text-[13px] text-ink-2">{t.cancelWarning}</p>
        {state.error && <p role="alert" className="text-[13px] text-rec-ink">{t.errors[state.error]}</p>}
        <button disabled={pending} className={`${small} border border-line-strong bg-surface text-rec-ink disabled:opacity-60`}>{t.cancelConfirm}</button>
      </form>
    </details>
  );
}
