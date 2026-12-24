import type { ReactNode } from "react";
import Link from "next/link";
import { getStudioContext } from "@/lib/dashboard";
import { readBilling } from "@/lib/billing";
import { billingState, closesFrom } from "@/lib/billing-rules";
import { dateLabel } from "@/lib/format";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { createSessionClient } from "@/lib/supabase/server";

const t = fr.billing;

/** At the top of the dashboard: booking is closed, or will close. Only owners hear about the subscription. */
export async function BillingNotice({ slug }: { slug: string }) {
  const { studio, role } = await getStudioContext(slug);
  const suspended = studio.status === "suspended";
  if (role === "owner") {
    const now = new Date();
    const b = await readBilling(await createSessionClient(), studio.id).catch((e) => {
      console.error("billing notice", e); // the dashboard matters more
      return null;
    });
    const state = b && billingState(b, now);
    if (state === "closed") return <Bar slug={slug}>{t.noticeClosed}</Bar>;
    if (state === "blocked") return <Bar>{t.noticeBlocked}</Bar>;
    if (state === "late" && !suspended) {
      return <Bar slug={slug}>{fill(t.noticeLate, { date: dateLabel(closesFrom(b!.due!, now), studio.timezone) })}</Bar>;
    }
  }
  return suspended ? <Bar>{fr.closed.dashboard}</Bar> : null;
}

function Bar({ slug, children }: { slug?: string; children: ReactNode }) {
  return (
    <div role="status" className="border-b border-line bg-raised px-6 py-3 text-[14px]">
      {children}
      {slug && <> <Link href={`/d/${slug}/abonnement`} className="underline underline-offset-4 max-md:flex max-md:min-h-11 max-md:items-center">{t.noticeLink}</Link></>}
    </div>
  );
}
