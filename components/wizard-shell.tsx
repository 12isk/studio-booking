import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { ThemeSwitch } from "@/components/theme-switch";
import { STEPS, stepIndex, type Step } from "@/lib/onboarding";
import { fr } from "@/lib/i18n/fr";

const t = fr.onboarding;

/** The setup's frame: logo and way out on top, then one step at a time. */
export function WizardShell({ children, done = false }: { children: ReactNode; done?: boolean }) {
  return (
    <div className="app flex min-h-dvh flex-col bg-stone">
      <header className="mx-auto flex h-16 w-full max-w-[800px] shrink-0 items-center justify-between px-5 md:px-6">
        <Logo name={fr.app.name} />
        <div className="flex items-center gap-2">
          <ThemeSwitch />
          {!done && <Link href="/d" className="inline-flex h-11 items-center rounded-lg px-2 text-[14px] text-ink-2 transition-colors duration-150 ease-studio hover:text-ink">{t.later}</Link>}
        </div>
      </header>
      <main className="mx-auto w-full max-w-[800px] flex-1 px-5 pt-4 pb-24 md:px-6 md:pt-10">{children}</main>
    </div>
  );
}

export function StepFrame({ step, children }: { step: Step; children: ReactNode }) {
  const n = stepIndex(step) + 1;
  return (
    <>
      <div className="flex items-center gap-4">
        <span className="timecode text-[13px] text-ink-2">{n}/{STEPS.length}</span>
        <span aria-hidden="true" className="h-px flex-1 bg-line-strong">
          <span className="block h-px bg-ink" style={{ width: `${(n / STEPS.length) * 100}%` }} />
        </span>
      </div>
      <h1 className="mt-5 text-[26px] font-medium leading-tight tracking-[-0.02em] md:text-[32px]">{t.steps[step].title}</h1>
      <p className="mt-1.5 max-w-prose text-[15px] leading-[24px] text-ink-2">{t.steps[step].hint}</p>
      <div className="mt-6 rounded-2xl border border-line bg-surface p-5 md:p-8">{children}</div>
    </>
  );
}

export const nextBtn =
  "inline-flex h-11 items-center justify-center rounded-lg bg-brand px-5 text-[15px] font-medium text-brand-fg transition-[background-color,transform] duration-150 ease-studio hover:bg-brand-hover active:scale-[0.99] disabled:opacity-60";

/** The bottom row of a step: back on the left, the form's own submit button on the right. */
export function StepFooter({ back, children }: { back?: string; children: ReactNode }) {
  return (
    <div className="mt-8 flex items-center justify-between gap-4 border-t border-line pt-5">
      {back ? <Link href={back} className="inline-flex h-11 items-center rounded-lg pr-3 text-[14px] text-ink-2 transition-colors duration-150 ease-studio hover:text-ink">{t.back}</Link> : <span />}
      {children}
    </div>
  );
}
