import { notFound } from "next/navigation";
import { LegalPage } from "@/components/legal-page";
import { SiteFooter } from "@/components/site-footer";
import { env } from "@/lib/env";
import { studioFooter } from "@/lib/footer";
import { StudioHeader } from "@/components/studio-header";
import { decodeHostParam } from "@/lib/host";
import { getDictionary } from "@/lib/i18n";
import type { StudioFacts } from "@/lib/i18n/legal/studio";
import type { LegalDoc } from "@/lib/i18n/legal/types";
import { studioFacts } from "@/lib/legal/studio";
import { bookingOpen, getStudioByHost } from "@/lib/tenant";

/** A studio's own legal notice or privacy page, filled in with its details. */
export async function StudioLegal({ params, make }: { params: Promise<{ host: string }>; make: (s: StudioFacts, locale: "fr" | "en") => LegalDoc }) {
  const host = decodeHostParam((await params).host);
  const studio = host ? await getStudioByHost(host) : null;
  if (!host || !studio) notFound();
  const locale = studio.locale === "en" ? "en" : "fr";
  const t = getDictionary(locale);
  return (
    <div className="flex min-h-dvh flex-col bg-stone text-ink">
      <StudioHeader studio={studio} book={bookingOpen(studio) ? t.studio.book : undefined} />
      <LegalPage doc={make(await studioFacts(host, studio), locale)} locale={locale} />
      <SiteFooter {...studioFooter(studio, env.supabaseUrl)} />
    </div>
  );
}
