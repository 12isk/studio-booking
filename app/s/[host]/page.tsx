import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRooms, getStudioByHost } from "@/lib/tenant";
import { getDictionary } from "@/lib/i18n";
import { decodeHostParam } from "@/lib/host";

export async function generateMetadata({ params }: PageProps<"/s/[host]">): Promise<Metadata> {
  const host = decodeHostParam((await params).host);
  const studio = host ? await getStudioByHost(host) : null;
  return { title: studio?.name ?? "Studio" };
}

// Week 1 placeholder: proves tenant resolution and theming. The full studio page lands in week 2.
export default function StudioHomePage({ params }: PageProps<"/s/[host]">) {
  return (
    <Suspense fallback={null}>
      <StudioHome params={params} />
    </Suspense>
  );
}

async function StudioHome({ params }: { params: Promise<{ host: string }> }) {
  const host = decodeHostParam((await params).host);
  const studio = host ? await getStudioByHost(host) : null;
  if (!host || !studio) notFound();
  const t = getDictionary(studio.locale);
  const rooms = await getRooms(host, studio.id);

  return (
    <main className="mx-auto w-full max-w-[720px] px-5 pt-12 pb-16 md:pt-20">
      <header>
        <span aria-hidden="true" className="block h-1 w-10 rounded-full bg-brand" />
        <h1 className="mt-6 text-[36px] font-medium leading-[1.08] tracking-[-0.02em] md:text-[48px]">{studio.name}</h1>
        {studio.address && <p className="mt-3 text-[16px] text-ink-2">{studio.address}</p>}
      </header>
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
      <p className="mt-8 text-[14px] text-ink-2">{t.studio.comingSoon}</p>
    </main>
  );
}
