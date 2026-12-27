import Link from "next/link";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import { connection } from "next/server";
import { RecDot } from "@/components/logo";
import { isoWeekday, localDateOf, wallMinutes } from "@/lib/time";
import { getDictionary } from "@/lib/i18n";
import { groupHours, hhmm, offeringPrice, openState } from "@/lib/format";
import { formatMoney, type Currency } from "@/lib/money";
import { coverPublicUrl } from "@/lib/studio-page";
import { env } from "@/lib/env";
import { StudioMotion } from "@/components/studio-motion";
import { BookLink, LookupLink, StudioHeader } from "@/components/studio-header";
import type { PublicOffering } from "@/lib/catalog";
import type { OpeningWindow } from "@/lib/slots";
import { bookingOpen, type PublicRoom, type PublicStudio } from "@/lib/tenant";

// Editorial layout (PlasmaOne reference): stone canvas, hairlines, one black action,
// a large quiet headline, a figures strip, then numbered sections. The cover photo fades
// into the canvas. The studio's brand colour is for the buttons and small marks, never a surface.
// `still` (the setup's preview) leaves out the scroll motion: everything shows at once.
export function StudioHome({ studio, rooms, offerings, hours, still = false }: {
  studio: PublicStudio; rooms: PublicRoom[]; offerings: PublicOffering[]; hours: OpeningWindow[]; still?: boolean;
}) {
  const locale = studio.locale === "en" ? "en" : "fr";
  const t = getDictionary(locale);
  const currency = studio.currency as Currency;
  const open = bookingOpen(studio);
  const studioHours = hours.filter((h) => h.roomId === null);
  const cheapest = offerings.length ? Math.min(...offerings.map((o) => o.priceMinor)) : null;
  const cover = studio.cover_path ? coverPublicUrl(env.supabaseUrl, studio.cover_path) : null;
  const gallery = studio.gallery_paths.map((p) => coverPublicUrl(env.supabaseUrl, p));

  return (
    <div className="flex min-h-dvh flex-col bg-stone text-ink">
      {!still && <StudioMotion />}
      <StudioHeader studio={studio} book={open ? t.studio.book : undefined} lookup={t.lookup.link} />

      <main className="flex-1">
        <section data-hero aria-labelledby="studio-name" className="mx-auto flex max-w-[1080px] flex-col items-center px-5 pt-16 text-center md:px-10 md:pt-24">
          <div className="rise" style={{ "--i": 0 } as CSSProperties}>
            {open ? (
              <Suspense fallback={<p className="h-7" />}><OpenNow hours={studioHours} timeZone={studio.timezone} t={t.studio} /></Suspense>
            ) : (
              <p className="inline-flex h-7 items-center rounded-full border border-black/[0.08] px-3 text-[12px] text-ink-2">{t.closed.label}</p>
            )}
          </div>
          <h1 id="studio-name" style={{ "--i": 1 } as CSSProperties} className="rise mt-6 max-w-[14ch] text-[44px] font-normal leading-[1.02] tracking-[-0.035em] [text-wrap:balance] md:text-[76px]">
            {studio.name}
          </h1>
          {studio.tagline && (
            <p style={{ "--i": 2 } as CSSProperties} className="rise mt-5 max-w-[34ch] text-[18px] leading-snug tracking-[-0.01em] text-ink-2 [text-wrap:balance] md:text-[22px]">{studio.tagline}</p>
          )}
          <div className="rise mt-9 flex flex-wrap items-center justify-center gap-2" style={{ "--i": 3 } as CSSProperties}>
            {open && <BookLink className="h-12 px-6 text-[14px]">{t.studio.bookCta}</BookLink>}
            <LookupLink className={`inline-flex h-12 px-6 text-[14px] ${open ? "sm:hidden" : ""}`}>{t.lookup.link}</LookupLink>
          </div>

          <dl style={{ "--i": 4 } as CSSProperties} className="rise mt-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[14px] tracking-[-0.01em]">
            <Figure count={rooms.length} value={String(rooms.length)} label={rooms.length > 1 ? t.studio.roomsMany : t.studio.roomsOne} />
            {cheapest !== null && <><Divider /><Figure label={t.studio.from} value={formatMoney(cheapest, currency, locale)} labelFirst /></>}
            {studio.deposit_percent > 0 && <><Divider /><Figure count={studio.deposit_percent} value={String(studio.deposit_percent)} suffix=" %" label={t.studio.deposit} /></>}
          </dl>
        </section>

        {cover ? (
          // Starts as a centered frame (CSS, so it holds without JS); StudioMotion opens the clip to full bleed on scroll.
          <div data-cover className="relative z-10 mt-14 h-[52vh] min-h-[280px] w-full overflow-hidden [clip-path:inset(0_max(20px,calc((100%-1000px)/2))_round_16px)] md:mt-20 md:h-[80vh]">
            <Image
              src={cover} alt="" fill sizes="100vw" quality={70} preload fetchPriority="high"
              className="object-cover object-center"
            />
          </div>
        ) : (
          <div className="mt-16 md:mt-24" />
        )}

        <Chapter index={chapterIndex(1)} title={t.studio.services}>
          <Hairline />
          <ul data-stagger>
            {offerings.map((o) => (
              <li key={o.id} className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1 border-b border-black/[0.08] py-6">
                <p className="text-[18px] tracking-[-0.02em] md:text-[22px]">{o.name}</p>
                <p className="timecode text-[14px] text-ink">{offeringPrice(o, currency, locale, t.booking)}</p>
                {o.description && <p className="col-span-2 max-w-[56ch] text-[14px] leading-relaxed text-ink-2">{o.description}</p>}
              </li>
            ))}
          </ul>
        </Chapter>

        {rooms.length > 0 && (
          <Chapter index={chapterIndex(2)} title={t.studio.rooms}>
            <Hairline />
            <div data-stagger className={`grid grid-cols-1 ${rooms.length === 2 ? "md:grid-cols-2" : rooms.length > 2 ? "md:grid-cols-3" : ""}`}>
              {rooms.map((r, i) => (
                <div key={r.id} className={`flex flex-col gap-3 py-7 md:px-8 md:first:pl-0 md:last:pr-0 ${i > 0 ? "border-t border-black/[0.08] md:border-t-0 md:border-l" : ""} ${i > 2 ? "md:border-t" : ""}`}>
                  {r.photo_path && (
                    <figure data-photo className="relative mb-2 aspect-[4/3] overflow-hidden rounded-[4px] bg-stone-deep">
                      <Image src={coverPublicUrl(env.supabaseUrl, r.photo_path)} alt={r.name} fill quality={70}
                        sizes={rooms.length > 1 ? "(min-width: 768px) 40vw, 100vw" : "(min-width: 768px) 70vw, 100vw"} className="object-cover object-center" />
                    </figure>
                  )}
                  <span className="timecode text-[12px] text-ink-3">{String(i + 1).padStart(2, "0")}</span>
                  <p className="text-[18px] tracking-[-0.02em] md:text-[22px]">{r.name}</p>
                  {r.description && <p className="text-[14px] leading-relaxed text-ink-2">{r.description}</p>}
                </div>
              ))}
            </div>
          </Chapter>
        )}

        {gallery.length > 0 && (
          <Chapter index={chapterIndex(rooms.length > 0 ? 3 : 2)} title={t.studio.gallery} wide>
            <Hairline />
            <div className="mt-8 grid grid-cols-12 gap-3 md:gap-4">
              {gallery.map((src, i) => (
                <figure key={src} data-photo className={`relative overflow-hidden rounded-[4px] bg-stone-deep ${TILES[i % TILES.length]}`}>
                  <Image src={src} alt="" fill quality={70} sizes="(min-width: 768px) 60vw, 100vw" className="object-cover object-center" />
                </figure>
              ))}
            </div>
          </Chapter>
        )}

        <Chapter index={chapterIndex(1 + (rooms.length > 0 ? 1 : 0) + (gallery.length > 0 ? 1 : 0) + 1)} title={t.studio.hours}>
          <Hairline />
          <dl data-stagger>
            {groupHours(studioHours, t.weekdays).map((g) => (
              <div key={g.days} className="flex min-h-14 items-center justify-between gap-4 border-b border-black/[0.08] text-[14px]">
                <dt>{g.days}</dt>
                <dd className={g.text ? "timecode text-ink-2" : "text-ink-3"}>{g.text ?? t.booking.closed}</dd>
              </div>
            ))}
          </dl>
        </Chapter>

        {open && <section data-reveal className="mx-auto flex max-w-[1080px] flex-col items-center px-5 py-20 text-center md:px-10 md:py-28">
          <h2 className="max-w-[18ch] text-[32px] font-normal leading-[1.08] tracking-[-0.03em] [text-wrap:balance] md:text-[44px]">
            {t.studio.bookCta}
          </h2>
          <BookLink className="mt-8 h-12 px-6 text-[14px]">{t.studio.book}</BookLink>
        </section>}
      </main>

      <footer className="border-t border-black/[0.08]">
        <div className="mx-auto flex max-w-[1080px] flex-col gap-3 px-5 py-8 text-[14px] text-ink-2 md:flex-row md:items-center md:px-10">
          <div className="flex flex-col gap-1 md:flex-row md:gap-6">
            {studio.address && <span>{studio.address}</span>}
            {studio.contact_phone && <a href={`tel:${studio.contact_phone}`} className="timecode hover:text-ink">{studio.contact_phone}</a>}
            {studio.contact_email && <a href={`mailto:${studio.contact_email}`} className="hover:text-ink">{studio.contact_email}</a>}
          </div>
          <Link href="/mes-reservations" className="underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink hover:underline md:ml-auto">{t.lookup.link}</Link>
        </div>
        <div className="mx-auto flex max-w-[1080px] flex-wrap gap-x-6 px-5 pb-8 text-[14px] text-ink-3 md:px-10">
          <Link href="/mentions-legales" className="inline-flex min-h-11 items-center underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink hover:underline">{t.legal.notice}</Link>
          <Link href="/confidentialite" className="inline-flex min-h-11 items-center underline-offset-4 transition-colors duration-150 ease-studio hover:text-ink hover:underline">{t.legal.privacy}</Link>
        </div>
      </footer>
    </div>
  );
}

function Figure({ value, label, labelFirst, count, suffix }: { value: string; label: string; labelFirst?: boolean; count?: number; suffix?: string }) {
  return (
    <div className="flex items-baseline gap-1.5 whitespace-nowrap">
      {labelFirst && <dt className="text-ink-2">{label}</dt>}
      <dd className="timecode font-medium text-ink"><span data-count={count}>{value}</span>{suffix}</dd>
      {!labelFirst && <dt className="text-ink-2">{label}</dt>}
    </div>
  );
}

const Hairline = () => <div data-line aria-hidden="true" className="h-px w-full bg-black/[0.12]" />;

const Divider = () => <span aria-hidden="true" className="h-3 w-px bg-black/[0.16]" />;

const chapterIndex = (n: number) => String(n).padStart(2, "0");

// Gallery rhythm on desktop: wide / tall, tall / wide, then a full-width plate. Phones: one column.
const TILES = [
  "col-span-12 aspect-[4/3] md:col-span-7 md:aspect-auto md:min-h-[440px]",
  "col-span-12 aspect-[4/5] md:col-span-5",
  "col-span-12 aspect-[4/5] md:col-span-5",
  "col-span-12 aspect-[4/3] md:col-span-7 md:aspect-auto md:min-h-[440px]",
  "col-span-12 aspect-[16/9]",
];

function Chapter({ index, title, children, wide }: { index: string; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <section className={`mx-auto grid max-w-[1080px] grid-cols-1 gap-6 px-5 py-14 md:gap-10 md:px-10 md:py-20 ${wide ? "" : "md:grid-cols-[220px_1fr]"}`}>
      <div data-reveal className={`flex items-baseline gap-3 md:flex-col md:gap-2 ${wide ? "" : "md:sticky md:top-24 md:self-start"}`}>
        <span className="timecode text-[12px] text-ink-3">{index}</span>
        <h2 className="text-[22px] font-normal leading-none tracking-[-0.03em] md:text-[32px]">{title}</h2>
      </div>
      <div>{children}</div>
    </section>
  );
}

// Live line above the name: the RecDot only when the studio is open right now.
async function OpenNow({ hours, timeZone, t }: {
  hours: { weekday: number; startMinute: number; endMinute: number }[]; timeZone: string; t: ReturnType<typeof getDictionary>["studio"];
}) {
  await connection();
  const now = new Date();
  const date = localDateOf(now, timeZone);
  const state = openState(hours, isoWeekday(date), wallMinutes(date, now, timeZone));
  return (
    <p className="inline-flex h-7 items-center gap-2 rounded-full border border-black/[0.08] px-3 text-[12px]">
      {state.open ? (
        <>
          <RecDot />
          <span className="text-ink">{t.openNow}</span>
          <span className="text-ink-2">{withTime(t.openUntil, hhmm(state.until))}</span>
        </>
      ) : (
        <>
          <span className="text-ink-2">{t.closedNow}</span>
          {state.opensAt !== null && <span className="text-ink-3">{withTime(t.opensAt, hhmm(state.opensAt))}</span>}
        </>
      )}
    </p>
  );
}

const withTime = (text: string, time: string) => {
  const [before, after] = text.split("{time}");
  return <>{before}<span className="timecode">{time}</span>{after}</>;
};
