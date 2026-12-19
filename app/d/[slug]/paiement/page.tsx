import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { getStudioContext } from "@/lib/dashboard";
import { fr } from "@/lib/i18n/fr";
import { PaymentEditor } from "./editor";

const t = fr.payment;

export default function PaymentPage({ params, searchParams }: PageProps<"/d/[slug]/paiement">) {
  return (
    <>
      <PageHeader title={t.title} />
      <main className="max-w-[760px] px-6 py-8 md:px-8">
        <Suspense fallback={null}><Payment params={params} searchParams={searchParams} /></Suspense>
      </main>
    </>
  );
}

async function Payment({ params, searchParams }: {
  params: Promise<{ slug: string }>; searchParams: Promise<{ stripe?: string | string[] }>;
}) {
  const { slug } = await params;
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return <p className="text-[14px] text-ink-2">{t.ownerOnly}</p>;

  return <PaymentEditor studio={ctx.studio} failed={(await searchParams).stripe === "erreur"} />;
}
