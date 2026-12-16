import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/app-shell";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { localDateOf } from "@/lib/time";
import { fr } from "@/lib/i18n/fr";
import { currencyLabel, type Currency } from "@/lib/money";
import { ManualBookingForm } from "../forms";

export default function NewBookingPage({ params }: PageProps<"/d/[slug]/reservation">) {
  return (
    <>
      <PageHeader title={fr.cal.newBooking} />
      <main className="px-6 py-8 md:px-8">
        <p className="mb-6 max-w-[640px] text-[14px] text-ink-2">{fr.cal.manualHint}</p>
        <Suspense fallback={null}><Form params={params} /></Suspense>
      </main>
    </>
  );
}

async function Form({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await connection();
  const ctx = await getStudioContext(slug);
  const { data: rooms } = await (await createSessionClient()).from("rooms").select("id, name").eq("studio_id", ctx.studio.id).eq("is_active", true).order("sort");
  return <ManualBookingForm slug={slug} rooms={rooms ?? []} today={localDateOf(new Date(), ctx.studio.timezone)} currencyLabel={currencyLabel(ctx.studio.currency as Currency)} />;
}
