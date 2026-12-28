import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { FormBones, Loading, RowBones } from "@/components/skeleton";
import { getStudioContext } from "@/lib/dashboard";
import { fr } from "@/lib/i18n/fr";
import { PricesEditor } from "./editor";

export default function PricesPage({ params }: PageProps<"/d/[slug]/tarifs">) {
  return (
    <>
      <PageHeader title={fr.prices.title} />
      <main className="grid grid-cols-1 gap-12 px-6 py-8 md:px-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
        <Suspense fallback={<Loading>
          <div className="space-y-12">
            <div><p className="mb-3 text-[13px] text-ink-3">{fr.prices.offerings}</p><RowBones rows={4} end="w-24" /></div>
            <div><p className="mb-3 text-[13px] text-ink-3">{fr.prices.addons}</p><RowBones rows={2} sub={false} row="min-h-12 px-4 py-2" end="w-24" /></div>
          </div>
          <div><p className="mb-3 text-[13px] text-ink-3">{fr.prices.add}</p><FormBones fields={5} /></div>
        </Loading>}><Prices params={params} /></Suspense>
      </main>
    </>
  );
}

async function Prices({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getStudioContext(slug);
  return <PricesEditor studio={ctx.studio} owner={ctx.role === "owner"} />;
}
