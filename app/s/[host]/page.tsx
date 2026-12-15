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
    <main className="mx-auto w-full max-w-xl px-5 py-10">
      <header className="rounded-xl bg-brand px-5 py-8 text-brand-fg">
        <h1 className="text-2xl font-semibold">{studio.name}</h1>
        {studio.address && <p className="mt-1 opacity-80">{studio.address}</p>}
      </header>
      <section className="mt-8">
        <h2 className="text-lg font-semibold">{t.studio.rooms}</h2>
        <ul className="mt-3 space-y-2">
          {rooms.map((r) => (
            <li key={r.id} className="rounded-lg border border-neutral-200 px-4 py-3">
              <p className="font-medium">{r.name}</p>
              {r.description && <p className="text-sm text-neutral-600">{r.description}</p>}
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-8 rounded-lg bg-accent px-4 py-3 text-accent-fg">{t.studio.comingSoon}</p>
    </main>
  );
}
