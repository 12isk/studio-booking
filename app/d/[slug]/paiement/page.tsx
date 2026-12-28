import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { ButtonBone, FieldBone, Loading } from "@/components/skeleton";
import { getStudioContext } from "@/lib/dashboard";
import { fr } from "@/lib/i18n/fr";
import { PaymentEditor } from "./editor";

const t = fr.payment;

export default function PaymentPage({ params, searchParams }: PageProps<"/d/[slug]/paiement">) {
  return (
    <>
      <PageHeader title={t.title} />
      <main className="max-w-[760px] px-6 py-8 md:px-8">
        <Suspense fallback={<Loading>
          <p className="mb-8 max-w-prose text-[14px] text-ink-2">{t.intro}</p>
          <p className="mb-3 text-[13px] text-ink-3">{t.methods}</p>
          <div className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-3"><FieldBone control="h-10" /><FieldBone control="h-10" /><FieldBone control="h-10" /></div>
          <FieldBone control="h-10" hint className="mt-20 max-w-xs" />
          <ButtonBone className="mt-8 h-10 w-28 rounded-lg" />
        </Loading>}><Payment params={params} searchParams={searchParams} /></Suspense>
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
