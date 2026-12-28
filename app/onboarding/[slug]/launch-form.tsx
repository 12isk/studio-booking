"use client";
import { useActionState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { goLive, type GoLiveState } from "./go-live";
import { StepFooter, nextBtn } from "@/components/wizard-shell";
import { SubmitButton } from "@/components/pending";
import type { Needed } from "@/lib/onboarding";
import { fr } from "@/lib/i18n/fr";

const t = fr.onboarding;
const NEEDED: Needed[] = ["salles", "tarifs", "horaires", "paiements"];

export function LaunchForm({ slug, address, missing, back }: { slug: string; address: string; missing: Needed[]; back: string }) {
  const [state, action] = useActionState<GoLiveState>(goLive.bind(null, slug), {});
  const todo = state.missing ?? missing;
  return (
    <form action={action}>
      <ul className="divide-y divide-line rounded-xl border border-line">
        {NEEDED.map((step) => (
          <li key={step}>
            {todo.includes(step) ? (
              <Link href={`/onboarding/${slug}/${step}`} className="flex min-h-12 items-center gap-3 px-4 text-[14px] transition-colors duration-150 ease-studio hover:bg-raised">
                <span aria-hidden="true" className="size-4 shrink-0 rounded-full border border-line-strong" />
                <span className="flex-1">{t.launch.needed[step]}</span>
                <span className="inline-flex items-center gap-1 text-rec-ink">{t.launch.todo}<ArrowRight size={16} strokeWidth={1.5} /></span>
              </Link>
            ) : (
              <p className="flex min-h-12 items-center gap-3 px-4 text-[14px]">
                <Check size={16} strokeWidth={1.5} className="shrink-0 text-ink-2" aria-label={t.launch.done} />{t.launch.needed[step]}
              </p>
            )}
          </li>
        ))}
      </ul>
      <dl className="mt-6">
        <dt className="text-[13px] font-medium text-ink-2">{t.slug}</dt>
        <dd className="timecode mt-1 break-all text-[14px]">{address}</dd>
      </dl>
      <p className="mt-1.5 text-[13px] text-ink-3">{t.launch.final} <Link href={`/onboarding/${slug}/studio`} className="text-ink-2 underline underline-offset-4 hover:text-ink">{t.launch.change}</Link></p>
      <Link href={`/onboarding/${slug}/apercu`} className="mt-4 inline-flex h-11 items-center rounded-lg border border-line-strong px-4 text-[14px] transition-colors duration-150 ease-studio hover:bg-raised">{t.launch.preview}</Link>
      {state.error && <p role="alert" className="mt-5 text-[13px] text-rec-ink">{t.launch.errors[state.error]}</p>}
      <StepFooter back={back}><SubmitButton disabled={todo.length > 0} className={nextBtn}>{t.launch.go}</SubmitButton></StepFooter>
    </form>
  );
}
