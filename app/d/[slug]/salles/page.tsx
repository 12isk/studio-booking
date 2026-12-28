import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { FormBones, Loading, RowBones } from "@/components/skeleton";
import { getStudioContext } from "@/lib/dashboard";
import { fr } from "@/lib/i18n/fr";
import { RoomsEditor } from "./editor";

export default function RoomsPage({ params }: PageProps<"/d/[slug]/salles">) {
  return (
    <>
      <PageHeader title={fr.rooms.title} />
      <main className="max-w-[704px] px-6 py-8 md:px-8">
        <p className="mb-6 text-[14px] text-ink-2">{fr.rooms.hint}</p>
        <Suspense fallback={<Loading>
          <RowBones />
          <p className="mt-8 mb-3 text-[13px] text-ink-3">{fr.rooms.addTitle}</p><FormBones hint />
        </Loading>}><Rooms params={params} /></Suspense>
      </main>
    </>
  );
}

async function Rooms({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getStudioContext(slug);
  return <RoomsEditor slug={slug} studioId={ctx.studio.id} owner={ctx.role === "owner"} />;
}
