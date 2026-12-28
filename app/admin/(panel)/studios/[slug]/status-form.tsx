"use client";
import { useActionState, useId } from "react";
import { dangerBtn, inputCls, labelCls } from "@/components/form-bits";
import { SubmitButton } from "@/components/pending";
import { fr } from "@/lib/i18n/fr";
import { reopenStudio, suspendStudio, type StatusState } from "./actions";

const t = fr.admin.detail;
const summary = "inline-flex h-10 max-md:h-11 cursor-pointer list-none items-center rounded-lg border border-line-strong px-4 text-[14px] font-medium transition-colors duration-150 ease-studio hover:bg-raised [&::-webkit-details-marker]:hidden";
const confirm = "h-10 max-md:h-11 rounded-lg border border-line-strong bg-surface px-4 text-[14px] font-medium transition-colors duration-150 ease-studio hover:bg-raised disabled:opacity-60";

/** One form for both: it stays on the page when the status changes, so its answer is still there to read. */
export function StatusForm({ slug, status }: { slug: string; status: "live" | "suspended" }) {
  const live = status === "live";
  const action = live ? suspendStudio.bind(null, slug) : reopenStudio.bind(null, slug);
  const [state, run] = useActionState<StatusState, FormData>(action, {});
  const id = useId();
  return (
    <div className="space-y-3">
      {state.done && <p role="status" className="text-[13px] text-ink-2">{t.done[state.done]}</p>}
      <details key={status}>
        <summary className={summary}>{live ? t.suspend : t.reopen}</summary>
        <form action={run} className="mt-3 max-w-[560px] space-y-4 rounded-xl border border-line bg-surface p-4">
          <p className="text-[14px] leading-relaxed text-ink-2">{live ? t.suspendWarning : t.reopenWarning}</p>
          {live && (
            <div>
              <label htmlFor={id} className={labelCls}>{t.reason}</label>
              <input id={id} name="reason" required minLength={3} maxLength={300} autoComplete="off" className={`${inputCls} max-md:h-11`} />
            </div>
          )}
          {state.error && <p role="alert" className="text-[13px] text-rec-ink">{t.errors[state.error]}</p>}
          <SubmitButton className={live ? dangerBtn : confirm}>{live ? t.suspendConfirm : t.reopenConfirm}</SubmitButton>
        </form>
      </details>
    </div>
  );
}
