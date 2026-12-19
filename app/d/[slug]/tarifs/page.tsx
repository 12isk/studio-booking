import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { getStudioContext } from "@/lib/dashboard";
import { fr } from "@/lib/i18n/fr";
import { PricesEditor } from "./editor";

export default function PricesPage({ params }: PageProps<"/d/[slug]/tarifs">) {
  return (
    <>
      <PageHeader title={fr.prices.title} />
      <main className="grid grid-cols-1 gap-12 px-6 py-8 md:px-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
        <Suspense fallback={null}><Prices params={params} /></Suspense>
      </main>
    </>
  );
}

async function Prices({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getStudioContext(slug);
  return <PricesEditor studio={ctx.studio} owner={ctx.role === "owner"} />;
}
