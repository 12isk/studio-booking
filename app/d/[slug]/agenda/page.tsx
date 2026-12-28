import { Suspense } from "react";
import { connection } from "next/server";
import { CalendarPlus } from "lucide-react";
import { ResultNote } from "@/components/result-note";
import { dangerBtn } from "@/components/form-bits";
import { PageHeader } from "@/components/app-shell";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { appUrl } from "@/lib/env";
import { fr } from "@/lib/i18n/fr";
import { regenerateIcsLink } from "./actions";
import { CopyLink } from "@/components/copy-link";
import { SubmitButton } from "@/components/pending";
import { Bone, Loading, TextBone } from "@/components/skeleton";

const t = fr.agenda;
type Search = { result?: string };

export default function AgendaPage({ params, searchParams }: PageProps<"/d/[slug]/agenda">) {
  return (
    <>
      <PageHeader title={t.title} />
      <main className="max-w-[760px] px-6 py-8 md:px-8">
        <Suspense fallback={<Loading>
          <p className="text-[14px] leading-relaxed text-ink-2">{t.intro}</p>
          <div className="mt-8 rounded-2xl border border-line bg-surface p-4">
            <div className="flex flex-col gap-3 sm:flex-row"><Bone className="h-9 rounded-lg sm:flex-1" /><Bone className="h-9 w-24 rounded-lg" /></div>
            <TextBone className="mt-4" width="w-48" />
          </div>
          <Bone className="mt-8 h-9 w-44 rounded-lg" />
        </Loading>}><Agenda params={params} searchParams={searchParams as Promise<Search>} /></Suspense>
      </main>
    </>
  );
}

const summary = "inline-flex h-9 cursor-pointer list-none items-center rounded-lg border border-line-strong px-3 text-[14px] text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised hover:text-ink [&::-webkit-details-marker]:hidden";

async function Agenda({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const sp = await searchParams;
  await connection();
  const ctx = await getStudioContext(slug);
  if (ctx.asAdmin) return <p className="text-[14px] leading-relaxed text-ink-2">{fr.admin.support.agenda}</p>;
  const supabase = await createSessionClient();
  const { data: me } = await supabase.from("studio_members").select("ics_token")
    .eq("studio_id", ctx.studio.id).eq("user_id", ctx.userId).single();
  const url = me ? `${appUrl()}/api/ics/${me.ics_token}` : null;
  const result = sp.result === "regenerated" ? t.regenerated : sp.result === "failed" ? t.failed : null;

  return (
    <>
      <p className="text-[14px] leading-relaxed text-ink-2">{t.intro}</p>
      {result && sp.result && <ResultNote result={sp.result} className="mt-6">{result}</ResultNote>}
      {url && (
        <section className="mt-8 rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input id="ics-url" readOnly value={url} aria-label={t.title}
              className="timecode h-9 min-w-0 flex-1 rounded-lg border border-line bg-raised px-3 text-[13px] text-ink-2" />
            <CopyLink value={url} label={t.copy} copiedLabel={t.copied} inputId="ics-url" />
          </div>
          <a href={url.replace(/^https?:/, "webcal:")}
            className="mt-4 inline-flex items-center gap-2 text-[14px] text-ink-2 underline-offset-4 hover:text-ink hover:underline">
            <CalendarPlus size={16} strokeWidth={1.5} />{t.open}
          </a>
        </section>
      )}
      <details className="mt-8">
        <summary className={summary}>{t.regenerate}</summary>
        <form action={regenerateIcsLink.bind(null, slug)} className="mt-3 space-y-3 rounded-xl border border-line bg-surface p-4">
          <p className="text-[14px] text-ink-2">{t.regenerateWarning}</p>
          <SubmitButton className={dangerBtn}>{t.regenerateConfirm}</SubmitButton>
        </form>
      </details>
    </>
  );
}
