import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { ManualInstructions } from "@/lib/payments/manual";
import { DEFAULT_MANUAL_HOLD_MINUTES } from "@/lib/payments";
import { fr } from "@/lib/i18n/fr";
import { connectState } from "@/lib/payments/stripe-account";
import { stripeMode } from "@/lib/payments/stripe-client";
import { PaymentForm } from "./form";
import { StripeCard } from "./stripe-card";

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

  const { data: accounts } = await (await createSessionClient()).from("payment_accounts")
    .select("provider, manual_instructions, hold_minutes, charges_enabled, stripe_livemode").eq("studio_id", ctx.studio.id);
  const account = accounts?.find((a) => a.provider === "manual");
  const card = connectState(ctx.studio, accounts?.find((a) => a.provider === "stripe") ?? null, stripeMode());
  const failed = (await searchParams).stripe === "erreur";
  const instructions = ManualInstructions.safeParse(account?.manual_instructions);
  return (
    <>
      {card !== "hidden" && <StripeCard slug={slug} state={card} failed={failed} />}
      <p className="mb-8 max-w-prose text-[14px] text-ink-2">{t.intro}{card === "active" && ` ${t.card.manualNote}`}</p>
      <PaymentForm slug={slug} initial={instructions.success ? instructions.data : []} holdMinutes={account?.hold_minutes ?? DEFAULT_MANUAL_HOLD_MINUTES} />
    </>
  );
}
