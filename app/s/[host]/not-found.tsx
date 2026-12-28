import { Suspense } from "react";
import { LostLinks } from "@/components/lost-links";
import { SiteFooter } from "@/components/site-footer";
import { StudioHeader } from "@/components/studio-header";
import { env } from "@/lib/env";
import { studioFooter } from "@/lib/footer";
import { getDictionary } from "@/lib/i18n";
import { requestStudioHost } from "@/lib/request-host";
import { bookingOpen, getStudioByHost } from "@/lib/tenant";
import { TextPageSkeleton } from "@/components/studio-skeletons";

// A wrong address on a studio's own site: the studio's page and footer, not ours. The guest came for the studio.
// Next gives this file no params, so the studio comes from the request's host.
export default function StudioNotFound() {
  return <Suspense fallback={<TextPageSkeleton />}><Lost /></Suspense>;
}

async function Lost() {
  const studio = await getStudioByHost(await requestStudioHost());
  const dict = getDictionary(studio?.locale);
  const t = dict.notFound;
  // Same title as the legal pages: the first word on the left, the rest on the right.
  const [first, ...rest] = t.title.split(" ");
  return (
    <div className="flex min-h-dvh flex-col bg-stone text-ink">
      {studio && <StudioHeader studio={studio} book={bookingOpen(studio) ? dict.studio.book : undefined} />}
      <main className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col px-5 pt-10 pb-20 md:px-10 md:pt-16 md:pb-28">
        <h1 className="rise text-[clamp(40px,13.6vw,148px)] font-medium leading-[0.92] tracking-[-0.055em]">
          {first} <span className="block text-right">{rest.join(" ")}</span>
        </h1>
        <div className="mt-16 grid grid-cols-1 gap-9 md:mt-28 md:grid-cols-12 md:gap-8">
          <p className="rise text-[26px] font-medium leading-[1.1] tracking-[-0.04em] text-ink-2 [text-wrap:balance] md:col-span-6 md:text-[34px]">{t.text}</p>
          <LostLinks className="rise md:col-span-5 md:col-start-8" links={[{ label: t.studioHome, href: "/" }, { label: dict.lookup.link, href: "/mes-reservations" }]} />
        </div>
      </main>
      {studio && <SiteFooter {...studioFooter(studio, env.supabaseUrl)} />}
    </div>
  );
}
