import { Suspense, type CSSProperties } from "react";
import Link from "next/link";
import { StudioHome } from "@/components/studio-home";
import { HomeSkeleton } from "@/components/studio-skeletons";
import { loadDraft } from "@/lib/preview";
import { brandColors, brandOf } from "@/lib/theme";
import { fr } from "@/lib/i18n/fr";
import { getDraft } from "../draft";

const t = fr.onboarding.preview;

export default function PreviewPage({ params }: PageProps<"/onboarding/[slug]/apercu">) {
  return <Suspense fallback={<HomeSkeleton />}><Preview params={params} /></Suspense>;
}

async function Preview({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const draft = await getDraft(slug);
  const page = await loadDraft(draft.id);
  return (
    <>
      {/* Same height as the page's own header, which slides under it. */}
      <div className="sticky top-0 z-40 flex h-14 items-center justify-between gap-4 bg-ink px-5 text-[14px] text-white">
        <p>{t.bar}</p>
        <Link href={`/onboarding/${slug}/${draft.step}`} className="inline-flex h-11 shrink-0 items-center underline-offset-4 hover:underline">{t.back}</Link>
      </div>
      <div inert lang={page.studio.locale} style={brandColors(brandOf(page.studio), "light") as CSSProperties}>
        <StudioHome {...page} still />
      </div>
    </>
  );
}
