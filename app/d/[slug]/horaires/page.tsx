import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { getStudioContext } from "@/lib/dashboard";
import { fr } from "@/lib/i18n/fr";
import { HoursEditor } from "./editor";

const t = fr.hours;

export default function HoursPage({ params }: PageProps<"/d/[slug]/horaires">) {
  return (
    <>
      <PageHeader title={t.title} />
      <main className="max-w-[760px] px-6 py-8 md:px-8">
        <p className="mb-6 text-[14px] text-ink-2">{t.hint}</p>
        <Suspense fallback={null}><Settings params={params} /></Suspense>
      </main>
    </>
  );
}

async function Settings({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return <p className="text-[14px] text-ink-2">{t.ownerOnly}</p>;
  return <HoursEditor slug={slug} studioId={ctx.studio.id} />;
}
