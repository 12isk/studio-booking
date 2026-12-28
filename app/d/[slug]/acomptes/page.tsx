import { Suspense } from "react";
import { connection } from "next/server";
import { Phone } from "lucide-react";
import { ResultNote } from "@/components/result-note";
import { dangerBtn } from "@/components/form-bits";
import { PageHeader } from "@/components/app-shell";
import { RecDot } from "@/components/logo";
import { SubmitButton } from "@/components/pending";
import { CardBones, Loading } from "@/components/skeleton";
import { getStudioContext } from "@/lib/dashboard";
import { loadPendingDeposits } from "@/lib/pending-deposits";
import { createSessionClient } from "@/lib/supabase/server";
import { ManualInstructions, MANUAL_METHODS } from "@/lib/payments/manual";
import { clock, dayLabel, deadlineLabel } from "@/lib/format";
import { localDateOf } from "@/lib/time";
import { formatMoney } from "@/lib/money";
import { fr } from "@/lib/i18n/fr";
import { confirmDeposit, releaseHold } from "./actions";

const t = fr.deposits;
type Search = { result?: string; ref?: string };

export default function DepositsPage({ params, searchParams }: PageProps<"/d/[slug]/acomptes">) {
  return (
    <>
      <PageHeader title={t.title} />
      <main className="max-w-[760px] px-6 py-8 md:px-8">
        <Suspense fallback={<Loading><p className="text-[14px] text-ink-2">{t.intro}</p><CardBones /></Loading>}><Deposits params={params} searchParams={searchParams as Promise<Search>} /></Suspense>
      </main>
    </>
  );
}

const control = "h-9 rounded-lg border border-line-strong bg-surface px-2 text-[14px] text-ink focus-visible:border-ink focus-visible:outline-none";

async function Deposits({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const { slug } = await params;
  const sp = await searchParams;
  await connection();
  const ctx = await getStudioContext(slug);
  const tz = ctx.studio.timezone;
  const now = new Date();
  const deposits = await loadPendingDeposits(ctx.studio.id, now);

  // Owners can read their own methods (RLS): list those first. Staff get the full list.
  const { data: account } = await (await createSessionClient()).from("payment_accounts")
    .select("manual_instructions").eq("studio_id", ctx.studio.id).eq("provider", "manual").maybeSingle();
  const own = ManualInstructions.safeParse(account?.manual_instructions);
  const ownMethods = own.success ? [...new Set(own.data.map((m) => m.method))] : [];
  const methods = [...ownMethods, ...MANUAL_METHODS.filter((m) => !ownMethods.includes(m))];

  const result = sp.result && sp.result in t.results ? t.results[sp.result as keyof typeof t.results] : null;
  const ref = sp.ref && /^[A-Z0-9]{4,16}$/.test(sp.ref) ? sp.ref : "";

  return (
    <>
      <p className="text-[14px] text-ink-2">{t.intro}</p>
      {result && sp.result && <ResultNote result={sp.result} className="mt-6">{result.replace("{reference}", ref)}</ResultNote>}

      {deposits.length === 0 ? (
        <p className="mt-8 text-[14px] text-ink-2">{t.empty}</p>
      ) : (
        <ul className="mt-8 space-y-3">
          {deposits.map((d) => (
            <li key={d.bookingId} className={`rounded-xl border border-line bg-surface p-4 ${d.expired ? "opacity-70" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-medium">{d.guestName}</p>
                  <p className="mt-0.5 text-[13px] text-ink-3">
                    {d.room} · <span className="first-letter:uppercase">{dayLabel(localDateOf(d.start, tz), "fr")}</span>{" "}
                    <span className="timecode">{clock(d.start, tz)}–{clock(d.end, tz)}</span>
                  </p>
                  {d.guestPhone && (
                    <a href={`tel:${d.guestPhone}`} className="timecode mt-1 inline-flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink">
                      <Phone size={14} strokeWidth={1.5} aria-label={t.call} />{d.guestPhone}
                    </a>
                  )}
                </div>
                <div className="text-right">
                  <p className="timecode text-[18px]">{formatMoney(d.depositMinor, d.currency, "fr")}</p>
                  <p className="timecode text-[13px] text-ink-3">{d.reference}</p>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-[13px] text-ink-2">
                    {d.released ? t.released : d.expired ? t.expired : <><RecDot />{t.expiresAt.replace("{time}", d.holdExpiresAt ? deadlineLabel(d.holdExpiresAt, now, tz, "fr") : "")}</>}
                  </p>
                </div>
              </div>

              <form action={confirmDeposit.bind(null, slug)} className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-4">
                <input type="hidden" name="bookingId" value={d.bookingId} />
                <label className="text-[13px] text-ink-3">
                  <span className="mb-1 block">{t.method}</span>
                  <select name="method" defaultValue={methods[0]} className={control}>
                    {methods.map((m) => <option key={m} value={m}>{fr.booking.methods[m]}</option>)}
                  </select>
                </label>
                <label className="min-w-40 flex-1 text-[13px] text-ink-3">
                  <span className="mb-1 block">{t.txRef}</span>
                  <input name="reference" maxLength={80} autoComplete="off" className={`${control} timecode w-full`} />
                </label>
                <SubmitButton className="h-9 rounded-full brand-fill px-4 text-[14px] transition-colors duration-150 ease-studio hover:brand-fill-hover">{t.received}</SubmitButton>
              </form>

              {!d.expired && (
                // Two steps without client JS: the disclosure holds the real submit.
                <details className="mt-2">
                  <summary className="inline-flex h-8 cursor-pointer list-none items-center rounded-lg px-2 text-[13px] text-ink-2 hover:bg-raised hover:text-ink [&::-webkit-details-marker]:hidden">{t.release}</summary>
                  <form action={releaseHold.bind(null, slug)} className="mt-1">
                    <input type="hidden" name="bookingId" value={d.bookingId} />
                    <SubmitButton className={dangerBtn}>{t.releaseConfirm}</SubmitButton>
                  </form>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
