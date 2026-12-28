import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { ButtonBone, FieldBone, Loading, RowBones } from "@/components/skeleton";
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
        <Suspense fallback={<Loading>
          <RowBones rows={7} sub={false} row="min-h-14 px-4 py-1.5 max-sm:h-[107px]" end="w-56 max-sm:w-24" />
          <div className="mt-[68px] grid grid-cols-1 gap-5 sm:grid-cols-3"><FieldBone hint /><FieldBone hint /><FieldBone hint /></div>
          <ButtonBone className="mt-6 h-10 max-md:h-11 w-28 rounded-lg" />
        </Loading>}><Settings params={params} /></Suspense>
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
