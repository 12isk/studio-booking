import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Phone } from "lucide-react";
import { ResultNote } from "@/components/result-note";
import { PageHeader } from "@/components/app-shell";
import { SubmitButton } from "@/components/pending";
import { CardBones, Loading } from "@/components/skeleton";
import { getStudioContext } from "@/lib/dashboard";
import { loadRefundQueue } from "@/lib/refund-queue";
import { refundAgeLabel } from "@/lib/refunds";
import { formatMoney } from "@/lib/money";
import { fr } from "@/lib/i18n/fr";
import { markRefundDone } from "./actions";

const t = fr.refunds;
type Search = { result?: string };

export default function RefundsPage({ params, searchParams }: PageProps<"/d/[slug]/remboursements">) {
  return (
    <>
      <PageHeader title={t.title} />
      <main className="max-w-[760px] px-6 py-8 md:px-8">
        <Suspense fallback={<Loading><p className="text-[14px] text-ink-2">{t.intro}</p><CardBones form={false} /></Loading>}><Refunds params={params} searchParams={searchParams as Promise<Search>} /></Suspense>
      </main>
    </>
  );
}

const control = "h-9 rounded-lg border border-line-strong bg-surface px-2 text-[14px] text-ink focus-visible:border-ink focus-visible:outline-none";

async function Refunds({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const sp = await searchParams;
  await connection();
  const ctx = await getStudioContext(slug);
  const tasks = await loadRefundQueue(ctx.studio.id);
  const result = sp.result && sp.result in t.results ? t.results[sp.result as keyof typeof t.results] : null;
  const methodLabel = (m: string) => (m in fr.booking.methods ? fr.booking.methods[m as keyof typeof fr.booking.methods] : m);

  return (
    <>
      <p className="text-[14px] text-ink-2">{t.intro}</p>
      {result && sp.result && <ResultNote result={sp.result} className="mt-6">{result}</ResultNote>}

      {tasks.length === 0 ? (
        <p className="mt-8 text-[14px] text-ink-2">{t.empty}</p>
      ) : (
        <ul className="mt-8 space-y-3">
          {tasks.map((r) => {
            const age = refundAgeLabel(r.ageHours);
            return (
              <li key={r.refundId} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium">{r.guestName}</p>
                    <p className="mt-0.5 text-[13px] text-ink-3">
                      {t.reasons[r.reason] ?? r.reason} ·{" "}
                      <Link href={`/d/${slug}/r/${r.reference}`} className="timecode underline-offset-4 hover:text-ink hover:underline">{r.reference}</Link>
                    </p>
                    {(r.payerPhone ?? r.guestPhone) && (
                      <a href={`tel:${r.payerPhone ?? r.guestPhone}`} className="timecode mt-1 inline-flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink">
                        <Phone size={14} strokeWidth={1.5} aria-label={t.call} />{r.payerPhone ?? r.guestPhone}
                      </a>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="timecode text-[18px]">{formatMoney(r.amountMinor, r.currency, "fr")}</p>
                    {r.method && <p className="text-[13px] text-ink-3">{t.paidWith.replace("{method}", methodLabel(r.method))}</p>}
                    <p className={`mt-1 text-[13px] ${age.late ? "text-rec-ink" : "text-ink-2"}`}>{age.text}</p>
                  </div>
                </div>

                {/* Two steps without client JS: the disclosure holds the reference and the real submit. */}
                <details className="mt-4 border-t border-line pt-4">
                  <summary className="inline-flex h-9 cursor-pointer list-none items-center rounded-full brand-fill px-4 text-[14px] transition-colors duration-150 ease-studio hover:brand-fill-hover [&::-webkit-details-marker]:hidden">{t.done}</summary>
                  <form action={markRefundDone.bind(null, slug)} className="mt-3 flex flex-wrap items-end gap-2">
                    <input type="hidden" name="refundId" value={r.refundId} />
                    <label className="min-w-40 flex-1 text-[13px] text-ink-3">
                      <span className="mb-1 block">{t.reference}</span>
                      <input name="reference" maxLength={80} autoComplete="off" className={`${control} timecode w-full`} />
                    </label>
                    <SubmitButton className="h-9 rounded-lg border border-line-strong px-3 text-[14px] text-ink transition-colors duration-150 ease-studio hover:bg-raised">{t.doneConfirm}</SubmitButton>
                  </form>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
