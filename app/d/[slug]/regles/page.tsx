import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { Bone, ButtonBone, FieldBone, Loading, TextBone } from "@/components/skeleton";
import { getStudioContext } from "@/lib/dashboard";
import { fr } from "@/lib/i18n/fr";
import { RulesEditor } from "./editor";

const t = fr.rules;

export default function RulesPage({ params }: PageProps<"/d/[slug]/regles">) {
  return (
    <>
      <PageHeader title={t.title} />
      <main className="max-w-[760px] px-6 py-8 md:px-8">
        <p className="mb-6 text-[14px] text-ink-2">{t.hint}</p>
        <Suspense fallback={<Loading>
          <TextBone className="mb-1.5 text-[13px]" width="w-36" />
          <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2"><Bone className="h-[98px] rounded-xl" /><Bone className="h-[98px] rounded-xl" /></div>
          <FieldBone hint className="max-w-56" />
          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-3"><FieldBone /><FieldBone /><FieldBone /></div>
          <Bone className="mt-4 h-[66px] rounded-xl" />
          <ButtonBone className="mt-12 h-10 max-md:h-11 w-28 rounded-lg" />
        </Loading>}><Settings params={params} /></Suspense>
      </main>
    </>
  );
}

async function Settings({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return <p className="text-[14px] text-ink-2">{t.ownerOnly}</p>;
  return <RulesEditor slug={slug} studioId={ctx.studio.id} />;
}
