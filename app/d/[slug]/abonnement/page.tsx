import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { Loading, RowBones, TextBone } from "@/components/skeleton";
import { fr } from "@/lib/i18n/fr";
import { Subscription } from "./subscription";

export default function SubscriptionPage({ params }: PageProps<"/d/[slug]/abonnement">) {
  return (
    <>
      <PageHeader title={fr.billing.title} />
      <main className="max-w-[704px] px-6 py-8 md:px-8">
        <Suspense fallback={<Loading>
          <div className="rounded-xl border border-line p-5"><TextBone className="text-[20px]" width="w-48" /><TextBone className="mt-1.5" width="w-64" /></div>
          <TextBone className="mt-10 mb-3" width="w-24" />
          <RowBones rows={2} />
        </Loading>}>{params.then(({ slug }) => <Subscription slug={slug} />)}</Suspense>
      </main>
    </>
  );
}
