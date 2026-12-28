"use client";
import { useActionState, useId } from "react";
import { dangerBtn, inputCls, labelCls } from "@/components/form-bits";
import { SubmitButton } from "@/components/pending";
import { fr } from "@/lib/i18n/fr";
import { addDomain, checkDomain, removeDomain, type DomainState } from "./domain-actions";

const t = fr.admin.domain;
const quiet = "inline-flex h-10 max-md:h-11 cursor-pointer list-none items-center rounded-lg border border-line-strong bg-surface px-4 text-[14px] font-medium transition-colors duration-150 ease-studio hover:bg-raised disabled:opacity-60 [&::-webkit-details-marker]:hidden";

function Answer({ state }: { state: DomainState }) {
  if (state.error) return <p role="alert" className="text-[13px] text-rec-ink">{t.errors[state.error]}</p>;
  return state.done ? <p role="status" className="text-[13px] text-ink-2">{t.done[state.done]}</p> : null;
}

export function DomainForm({ slug, domains }: { slug: string; domains: { hostname: string; works: boolean }[] }) {
  const [state, add] = useActionState<DomainState, FormData>(addDomain.bind(null, slug), {});
  const id = useId();
  // "Added" would stay on screen after that same address is removed.
  const gone = state.done && !domains.some((d) => d.hostname === state.hostname);
  return (
    <div className="space-y-4">
      {domains.map((d) => <Domain key={d.hostname} slug={slug} {...d} />)}
      <form action={add} className="max-w-[560px] space-y-3">
        <label htmlFor={id} className={labelCls}>{t.label}</label>
        <div className="flex gap-3">
          <input key={state.at} id={id} name="hostname" required maxLength={300} defaultValue={state.typed} placeholder="reserver.monstudio.com" autoComplete="off" autoCapitalize="none" spellCheck={false} className={`${inputCls} max-md:h-11`} />
          <SubmitButton className={`${quiet} shrink-0`}>{t.add}</SubmitButton>
        </div>
        {!gone && <Answer state={state} />}
      </form>
    </div>
  );
}

function Domain({ slug, hostname, works }: { slug: string; hostname: string; works: boolean }) {
  const [checked, check] = useActionState<DomainState, FormData>(checkDomain.bind(null, slug, hostname), {});
  const [removed, remove] = useActionState<DomainState, FormData>(removeDomain.bind(null, slug, hostname), {});
  return (
    <div className="max-w-[560px] space-y-3 rounded-xl border border-line p-4">
      <p className="text-[14px]"><span className="timecode break-all">{hostname}</span> <span className="text-ink-2">· {works ? t.works : t.waiting}</span></p>
      {!works && <ol className="list-decimal space-y-1 pl-5 text-[14px] leading-relaxed text-ink-2">{t.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
      <Answer state={removed.error ? removed : checked} />
      <div className="flex flex-wrap items-start gap-3">
        <form action={check}><SubmitButton className={quiet}>{t.check}</SubmitButton></form>
        <details>
          <summary className={quiet}>{t.remove}</summary>
          <form action={remove} className="mt-3 space-y-3">
            <p className="text-[14px] leading-relaxed text-ink-2">{t.removeWarning}</p>
            <SubmitButton className={dangerBtn}>{t.removeConfirm}</SubmitButton>
          </form>
        </details>
      </div>
    </div>
  );
}
