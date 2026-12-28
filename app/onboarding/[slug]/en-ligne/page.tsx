import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import { RecDot } from "@/components/logo";
import { WizardShell, nextBtn } from "@/components/wizard-shell";
import { StepSkeleton } from "@/components/skeleton";
import { getStudioContext } from "@/lib/dashboard";
import { studioUrl } from "@/lib/env";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";

const t = fr.onboarding.online;

export default function OnlinePage({ params }: PageProps<"/onboarding/[slug]/en-ligne">) {
  return <WizardShell done><Suspense fallback={<StepSkeleton />}><Online params={params} /></Suspense></WizardShell>;
}

async function Online({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { role, studio } = await getStudioContext(slug);
  if (role !== "owner") notFound();
  if (studio.status !== "live") redirect(`/onboarding/${slug}/${studio.onboarding_step}`);
  const url = studioUrl(slug);
  return (
    <>
      <p className="flex items-center gap-2 text-[14px] text-ink-2"><RecDot />{t.label}</p>
      <h1 className="mt-4 text-[26px] font-medium leading-tight tracking-[-0.02em] md:text-[32px]">{fill(t.title, { name: studio.name })}</h1>
      <p className="mt-1.5 max-w-prose text-[15px] leading-[24px] text-ink-2">{t.body}</p>
      <div className="mt-6 rounded-2xl border border-line bg-surface p-5 md:p-8">
        <label htmlFor="studio-link" className="mb-1.5 block text-[13px] font-medium text-ink-2">{t.link}</label>
        <div className="flex items-center gap-2">
          <input id="studio-link" readOnly value={url} className="timecode h-11 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-ink focus-visible:border-ink focus-visible:outline-none" />
          <CopyLink value={url} label={t.copy} copiedLabel={t.copied} inputId="studio-link" />
        </div>
        <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-5">
          <a href={url} target="_blank" rel="noreferrer" className={nextBtn}>{t.open}</a>
          <Link href={`/d/${slug}/equipe`} className="inline-flex h-11 items-center rounded-lg border border-line-strong px-5 text-[15px] transition-colors duration-150 ease-studio hover:bg-raised">{t.team}</Link>
          <Link href={`/d/${slug}`} className="inline-flex h-11 items-center px-2 text-[14px] text-ink-2 hover:text-ink">{t.calendar}</Link>
        </div>
      </div>
    </>
  );
}
