import { Suspense } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { StatusLabel } from "@/components/studio-table";
import { Loading, RowBones } from "@/components/skeleton";
import { listAdminStudios, type AdminStudio } from "@/lib/admin";
import { byAttention, stuckDays, studioFlags, type StudioFlag } from "@/lib/admin-rules";
import { env } from "@/lib/env";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { formatMoney } from "@/lib/money";
import { onDay } from "./format";

const t = fr.admin.list;
const cols = "lg:grid-cols-[1.5fr_100px_100px_120px_60px_110px_1.2fr]";

export default function AdminPage() {
  return (
    <>
      <PageHeader title={fr.admin.studios} />
      <main className="w-full max-w-[1440px] px-6 py-8 md:px-8">
        <Suspense fallback={<Loading><RowBones rows={4} /></Loading>}><Studios /></Suspense>
      </main>
    </>
  );
}

function flagText(flag: StudioFlag, s: AdminStudio, now: Date) {
  if (flag === "stuck") return fill(t.stuck, { n: String(stuckDays(s.stepAt!, now)) });
  if (flag === "unpaid") return s.billing.autoSuspended ? t.closedUnpaid : t.unpaid;
  if (flag === "blocked") return t.blocked;
  return s.overdueRefunds === 1 ? t.refundOne : fill(t.refundMany, { n: String(s.overdueRefunds) });
}

async function Studios() {
  const studios = await listAdminStudios();
  const now = new Date();
  if (!studios.length) return <p className="text-[14px] text-ink-2">{t.empty}</p>;
  const rows = studios.map((s) => ({ ...s, flags: studioFlags(s, now) })).sort(byAttention);
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <div className={`hidden gap-4 border-b border-line bg-raised/60 px-4 py-2.5 text-[12px] text-ink-3 lg:grid ${cols}`}>
        <span>{t.studio}</span><span>{t.status}</span><span>{t.created}</span><span>{t.lastBooking}</span><span>{t.upcoming}</span><span>{t.price}</span><span>{t.attention}</span>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((s) => (
          <li key={s.id}>
            <Link href={`/admin/studios/${s.slug}`}
              className={`grid min-h-12 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-2.5 transition-colors duration-150 ease-studio hover:bg-raised/60 ${cols}`}>
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-medium">{s.name}</span>
                <span className="timecode hidden truncate text-[12px] text-ink-3 sm:block">{s.slug}.{env.rootDomain}</span>
              </span>
              <StatusLabel status={s.status} />
              <span className="timecode hidden text-[13px] text-ink-2 lg:block">{onDay(s.createdAt)}</span>
              <span className="timecode hidden text-[13px] text-ink-2 lg:block">{s.lastBookingAt ? onDay(s.lastBookingAt) : t.none}</span>
              <span className="timecode hidden text-[13px] text-ink-2 lg:block">{s.upcoming}</span>
              <span className="timecode hidden text-[13px] text-ink-2 lg:block">{s.billing.priceMinor === null ? fr.billing.free : formatMoney(s.billing.priceMinor, s.currency)}</span>
              <span className="col-span-2 text-[13px] text-rec-ink empty:hidden lg:col-span-1 lg:empty:block">
                {s.flags.map((f) => flagText(f, s, now)).join(" · ")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
