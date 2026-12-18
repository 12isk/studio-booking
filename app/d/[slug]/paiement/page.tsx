import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { ManualInstructions } from "@/lib/payments/manual";
import { DEFAULT_MANUAL_HOLD_MINUTES } from "@/lib/payments";
import { fr } from "@/lib/i18n/fr";
import { PaymentForm } from "./form";

const t = fr.payment;

export default function PaymentPage({ params }: PageProps<"/d/[slug]/paiement">) {
  return (
    <>
      <PageHeader title={t.title} />
      <main className="max-w-[760px] px-6 py-8 md:px-8">
        <Suspense fallback={null}><Payment params={params} /></Suspense>
      </main>
    </>
  );
}

async function Payment({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getStudioContext(slug);
  if (ctx.role !== "owner") return <p className="text-[14px] text-ink-2">{t.ownerOnly}</p>;

  const { data: account } = await (await createSessionClient()).from("payment_accounts")
    .select("manual_instructions, hold_minutes").eq("studio_id", ctx.studio.id).eq("provider", "manual").maybeSingle();
  const instructions = ManualInstructions.safeParse(account?.manual_instructions);
  return (
    <>
      <p className="mb-8 max-w-prose text-[14px] text-ink-2">{t.intro}</p>
      <PaymentForm slug={slug} initial={instructions.success ? instructions.data : []} holdMinutes={account?.hold_minutes ?? DEFAULT_MANUAL_HOLD_MINUTES} />
    </>
  );
}
