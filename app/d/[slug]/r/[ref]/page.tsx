import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ChevronLeft, Phone } from "lucide-react";
import { dangerBtn } from "@/components/form-bits";
import { PageHeader } from "@/components/app-shell";
import { ResultNote } from "@/components/result-note";
import { SubmitButton } from "@/components/pending";
import { Bone, Loading, TextBone } from "@/components/skeleton";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { cancelReasonLabel, requestDeadline, staffActions } from "@/lib/booking-status";
import { refundKept } from "@/lib/refunds";
import { clock, dayLabel, deadlineLabel } from "@/lib/format";
import { localDateOf, parseRange } from "@/lib/time";
import { formatMoney, type Currency } from "@/lib/money";
import { fr } from "@/lib/i18n/fr";
import { approveRequest, cancelBooking, declineRequest } from "./actions";

const t = fr.bookingPage;
type Search = { result?: string; refund?: string };

export default function BookingPage({ params, searchParams }: PageProps<"/d/[slug]/r/[ref]">) {
  return (
    <Suspense fallback={<BookingSkeleton />}>
      <Booking params={params} searchParams={searchParams as Promise<Search>} />
    </Suspense>
  );
}

function BookingSkeleton() {
  return (
    <>
      <PageHeader title={t.title}><Bone className="h-8 w-24 rounded-lg" /></PageHeader>
      <main className="max-w-[640px] px-6 py-8 md:px-8">
        <Loading>
          <TextBone className="text-[13px]" width="w-20" />
          <TextBone className="mt-1 text-[22px]" width="w-48" />
          <div className="mt-6 divide-y divide-line border-y border-line">
            {["w-56", "w-20", "w-28", "w-32", "w-44", "w-24", "w-40"].map((w) => (
              <div key={w} className="grid grid-cols-[120px_1fr] gap-4 py-2.5"><TextBone width="w-16" /><TextBone width={w} /></div>
            ))}
          </div>
          <Bone className="mt-8 h-9 w-36 rounded-lg" />
        </Loading>
      </main>
    </>
  );
}

const field = "w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-[14px] text-ink focus-visible:border-ink focus-visible:outline-none";
const summary = "inline-flex h-9 cursor-pointer list-none items-center rounded-lg border border-line-strong px-3 text-[14px] text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised hover:text-ink [&::-webkit-details-marker]:hidden";

async function Booking({ params, searchParams }: { params: Promise<{ slug: string; ref: string }>; searchParams: Promise<Search> }) {
  const { slug, ref } = await params;
  const sp = await searchParams;
  await connection();
  if (!/^[A-Z0-9]{4,16}$/.test(ref)) notFound();
  const ctx = await getStudioContext(slug);
  const tz = ctx.studio.timezone;
  const supabase = await createSessionClient();

  const { data: b } = await supabase.from("bookings")
    .select("id, reference, status, source, during, guest_name, guest_phone, guest_email, guest_note, room_id, offering_id, total_minor, deposit_minor, currency, request_expires_at, cancel_reason")
    .eq("studio_id", ctx.studio.id).eq("reference", ref).maybeSingle();
  if (!b) notFound();

  const [{ data: room }, { data: offering }, { data: payments }, { data: refunds }] = await Promise.all([
    supabase.from("rooms").select("name").eq("id", b.room_id).single(),
    b.offering_id ? supabase.from("offerings").select("name").eq("id", b.offering_id).single() : Promise.resolve({ data: null }),
    supabase.from("payments").select("amount_minor, method, provider, provider_payment_id").eq("booking_id", b.id).eq("status", "succeeded"),
    supabase.from("refunds").select("id, amount_minor, status, reason, manual_reference").eq("booking_id", b.id).order("created_at"),
  ]);

  const now = new Date();
  const { start, end } = parseRange(b.during);
  const can = staffActions(b.status, start, now);
  const currency = b.currency as Currency;
  const money = (m: number) => formatMoney(m, currency, "fr");
  const paid = payments?.[0];
  const byCard = paid?.provider === "stripe";
  const result = sp.result && sp.result in t.results ? t.results[sp.result as keyof typeof t.results] : null;
  const status = t.statuses[b.status as keyof typeof t.statuses] ?? b.status;
  const methodLabel = (m: string | null) => (m && m in fr.booking.methods ? fr.booking.methods[m as keyof typeof fr.booking.methods] : m ?? "");

  const rows: [string, React.ReactNode][] = [
    [t.when, <><span className="first-letter:uppercase">{dayLabel(localDateOf(start, tz), "fr", "long")}</span>{" "}<span className="timecode">{clock(start, tz)}–{clock(end, tz)}</span></>],
    [t.room, room?.name ?? ""],
    ...(offering ? [[t.service, offering.name] as [string, React.ReactNode]] : []),
    [t.phone, b.guest_phone
      ? <a key="p" href={`tel:${b.guest_phone}`} className="timecode inline-flex items-center gap-1.5 hover:text-ink"><Phone size={14} strokeWidth={1.5} />{b.guest_phone}</a>
      : "—"],
    ...(b.guest_email ? [[t.email, b.guest_email] as [string, React.ReactNode]] : []),
    ...(b.guest_note ? [[t.note, b.guest_note] as [string, React.ReactNode]] : []),
    [t.total, <span key="t" className="timecode">{money(b.total_minor)}</span>],
    [t.deposit, paid
      ? <span key="d"><span className="timecode">{money(paid.amount_minor)}</span> · {t.paidVia.replace("{method}", methodLabel(paid.method))}{paid.provider_payment_id && <span className="timecode text-ink-3"> · {paid.provider_payment_id}</span>}</span>
      : t.noDeposit],
    ...(b.cancel_reason ? [[t.reason, cancelReasonLabel(b.cancel_reason, { requestExpired: t.reasonExpired })] as [string, React.ReactNode]] : []),
  ];

  return (
    <>
      <PageHeader title={<span className="flex items-center gap-2">{t.title} <span className="timecode text-ink-3">{b.reference}</span></span>}>
        <Link href={`/d/${slug}?date=${localDateOf(start, tz)}`} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[13px] text-ink-2 hover:bg-raised hover:text-ink">
          <ChevronLeft size={16} strokeWidth={1.5} />{t.back}
        </Link>
      </PageHeader>
      <main className="max-w-[640px] px-6 py-8 md:px-8">
        {result && sp.result && (
          <ResultNote result={sp.result} className="mb-6">{result}{sp.refund === "1" && <> {byCard ? t.refundQueuedCard : t.refundQueued}</>}</ResultNote>
        )}

        <p className="text-[13px] text-ink-3">{status}</p>
        <h2 className="mt-1 text-[22px] font-normal">{b.guest_name}</h2>
        {b.status === "pending_approval" && (
          <p className="mt-1 text-[13px] text-ink-2">
            {t.requestExpires.replace("{time}", deadlineLabel(requestDeadline(b.request_expires_at ? new Date(b.request_expires_at) : null, start), now, tz, "fr"))}
          </p>
        )}

        <dl className="mt-6 divide-y divide-line border-y border-line">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[120px_1fr] gap-4 py-2.5 text-[14px]">
              <dt className="text-ink-3">{k}</dt><dd className="min-w-0 break-words text-ink">{v}</dd>
            </div>
          ))}
        </dl>

        {refunds && refunds.length > 0 && (
          <section className="mt-8">
            <h3 className="text-[13px] text-ink-3">{t.refunds}</h3>
            <ul className="mt-2 divide-y divide-line border-y border-line">
              {refunds.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-4 py-2.5 text-[14px]">
                  {refundKept(r) ? <span>{t.depositKept}</span> : <span className="timecode">{money(r.amount_minor)}</span>}
                  <span className="text-ink-2">
                    {!refundKept(r) && (t.refundStatus[r.status as keyof typeof t.refundStatus] ?? r.status)}
                    {r.manual_reference && <span className="timecode text-ink-3"> · {r.manual_reference}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(can.approve || can.decline || can.cancel) && (
          <div className="mt-8 flex flex-wrap items-start gap-2">
            {can.approve && (
              <form action={approveRequest.bind(null, slug)}>
                <input type="hidden" name="bookingId" value={b.id} />
                <SubmitButton className="h-9 rounded-full brand-fill px-4 text-[14px] transition-colors duration-150 ease-studio hover:brand-fill-hover">{t.approve}</SubmitButton>
              </form>
            )}
            {(can.decline || can.cancel) && (
              // Two steps without client JS: the disclosure holds the reason and the real submit.
              <details className="w-full sm:w-auto sm:flex-1">
                <summary className={summary}>{can.decline ? t.decline : t.cancel}</summary>
                <form action={(can.decline ? declineRequest : cancelBooking).bind(null, slug)} className="mt-3 space-y-3 rounded-xl border border-line bg-surface p-4">
                  <input type="hidden" name="bookingId" value={b.id} />
                  <label className="block text-[13px] text-ink-3">
                    <span className="mb-1 block">{t.reasonLabel}</span>
                    <textarea name="reason" maxLength={300} rows={2} className={field} />
                  </label>
                  {paid && <p className="text-[13px] text-ink-2">{(byCard ? t.refundNoteCard : t.refundNote).replace("{amount}", money(paid.amount_minor))}</p>}
                  <SubmitButton className={dangerBtn}>{can.decline ? t.declineConfirm : t.cancelConfirm}</SubmitButton>
                </form>
              </details>
            )}
          </div>
        )}
      </main>
    </>
  );
}
