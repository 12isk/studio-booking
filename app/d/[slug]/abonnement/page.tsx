import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { fr } from "@/lib/i18n/fr";
import { Subscription } from "./subscription";

export default function SubscriptionPage({ params }: PageProps<"/d/[slug]/abonnement">) {
  return (
    <>
      <PageHeader title={fr.billing.title} />
      <main className="max-w-[704px] px-6 py-8 md:px-8">
        <Suspense fallback={null}>{params.then(({ slug }) => <Subscription slug={slug} />)}</Suspense>
      </main>
    </>
  );
}
