import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getStudioByHost } from "@/lib/tenant";
import { getDictionary } from "@/lib/i18n";
import { decodeHostParam } from "@/lib/host";
import { loadCatalog } from "@/lib/public-booking";
import { hhmm, offeringPrice } from "@/lib/format";
import type { Currency } from "@/lib/money";

export async function generateMetadata({ params }: PageProps<"/s/[host]">): Promise<Metadata> {
  const host = decodeHostParam((await params).host);
  const studio = host ? await getStudioByHost(host) : null;
  return { title: studio?.name ?? "Studio" };
}

export default function StudioHomePage({ params }: PageProps<"/s/[host]">) {
  return (
    <Suspense fallback={null}>
      <StudioHome params={params} />
    </Suspense>
  );
}

async function StudioHome({ params }: { params: Promise<{ host: string }> }) {
  const host = decodeHostParam((await params).host);
  const cat = host ? await loadCatalog(host) : null;
  if (!cat) notFound();
  const { studio, rooms, offerings, hours } = cat;
  const locale = studio.locale === "en" ? "en" : "fr";
  const t = getDictionary(locale);
  const currency = studio.currency as Currency;
  const studioHours = hours.filter((h) => h.roomId === null);

  return (
    <main className="mx-auto w-full max-w-[720px] px-5 pt-12 pb-16 md:pt-20">
      <header>
        <span aria-hidden="true" className="block h-1 w-10 rounded-full bg-brand" />
        <h1 className="mt-6 text-[36px] font-medium leading-[1.08] tracking-[-0.02em] md:text-[48px]">{studio.name}</h1>
        {studio.address && <p className="mt-3 text-[16px] text-ink-2">{studio.address}</p>}
        <Link
          href="/reserver"
          className="mt-8 inline-flex h-11 items-center rounded-lg bg-brand px-5 text-[15px] font-medium text-brand-fg transition-opacity duration-150 ease-studio hover:opacity-90"
        >
          {t.booking.title}
        </Link>
      </header>

      <section className="mt-14">
        <h2 className="text-[13px] text-ink-3">{t.booking.offering}</h2>
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {offerings.map((o) => (
            <li key={o.id} className="flex items-baseline justify-between gap-4 py-4">
              <div className="min-w-0">
                <p className="text-[16px] font-medium">{o.name}</p>
                {o.description && <p className="mt-1 text-[14px] text-ink-2">{o.description}</p>}
              </div>
              <p className="timecode shrink-0 text-[14px] text-ink-2">{offeringPrice(o, currency, locale, t.booking)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="text-[13px] text-ink-3">{t.studio.rooms}</h2>
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {rooms.map((r) => (
            <li key={r.id} className="py-4">
              <p className="text-[16px] font-medium">{r.name}</p>
              {r.description && <p className="mt-1 text-[14px] text-ink-2">{r.description}</p>}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="text-[13px] text-ink-3">{t.booking.hours}</h2>
        <dl className="mt-3 divide-y divide-line border-y border-line">
          {([1, 2, 3, 4, 5, 6, 7] as const).map((d) => {
            const day = studioHours.filter((h) => h.weekday === d);
            return (
              <div key={d} className="flex h-11 items-center justify-between text-[14px]">
                <dt className="text-ink-2">{t.weekdays[d]}</dt>
                <dd className="timecode text-ink">
                  {day.length ? day.map((h) => `${hhmm(h.startMinute)} – ${hhmm(h.endMinute)}`).join(", ") : <span className="font-sans text-ink-3">{t.booking.closed}</span>}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>
    </main>
  );
}
