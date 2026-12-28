import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/app-shell";
import { primaryBtn } from "@/components/form-bits";
import { StatusLabel } from "@/components/studio-table";
import { ButtonBone, Loading, RowBones, TextBone } from "@/components/skeleton";
import { adminLog, listAdminStudios, studioDomains } from "@/lib/admin";
import { studioUrl } from "@/lib/env";
import { fr } from "@/lib/i18n/fr";
import { atTime, onDay } from "../../format";
import { Billing } from "./billing";
import { DomainForm } from "./domain-form";
import { StatusForm } from "./status-form";

const t = fr.admin.detail;
const lookup = (labels: Record<string, string>, key: string) => labels[key] ?? key;

export default function AdminStudioPage({ params }: PageProps<"/admin/studios/[slug]">) {
  return (
    <>
      <PageHeader title={<Link href="/admin" className="inline-flex max-md:min-h-11 items-center underline-offset-4 hover:underline">{fr.admin.studios}</Link>} />
      <main className="max-w-[760px] px-6 py-8 md:px-8">
        <Suspense fallback={<Loading>
          <TextBone className="text-[24px]" width="w-56" />
          <div className="mt-5 mb-10 flex gap-3"><ButtonBone className="h-10 max-md:h-11 w-44 rounded-lg" /><ButtonBone className="h-10 max-md:h-11 w-28 rounded-lg" /></div>
          <RowBones rows={7} sub={false} row="px-4 py-3" />
        </Loading>}><Studio params={params} /></Suspense>
      </main>
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:gap-4">
      <dt className="shrink-0 text-[13px] text-ink-3 sm:w-52">{label}</dt>
      <dd className="min-w-0 break-words text-[14px]">{children}</dd>
    </div>
  );
}

/** A price change with no detail made the studio free. */
function LogDetail({ action, detail }: { action: string; detail: string | null }) {
  const text = detail ?? (action === "set_price" ? fr.billing.free : null);
  return text && <span className="text-ink-2"> · {text}</span>;
}

async function Studio({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = (await listAdminStudios()).find((x) => x.slug === slug);
  if (!s) notFound();
  const [log, domains] = await Promise.all([adminLog(s.id), studioDomains(s.id)]);
  const num = (n: ReactNode) => <span className="timecode">{n}</span>;
  return (
    <div className="space-y-10">
      <section>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h2 className="text-[24px] font-medium leading-tight tracking-[-0.01em]">{s.name}</h2>
          <StatusLabel status={s.status} />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Link href={`/d/${s.slug}`} prefetch={false} className={`${primaryBtn} max-md:h-11`}>{t.openDashboard}</Link>
          {s.wentLiveAt && (
            <a href={studioUrl(s.slug)} target="_blank" rel="noreferrer"
              className="inline-flex h-10 max-md:h-11 items-center gap-2 rounded-lg border border-line-strong px-4 text-[14px] font-medium transition-colors duration-150 ease-studio hover:bg-raised">
              {t.openSite}<ExternalLink size={16} strokeWidth={1.5} />
            </a>
          )}
        </div>
      </section>

      <dl className="divide-y divide-line rounded-xl border border-line">
        <Fact label={t.owners}>{s.ownerEmails.length ? s.ownerEmails.join(", ") : t.noOwner}</Fact>
        <Fact label={t.contact}>{s.contactEmail ?? t.missing}</Fact>
        <Fact label={t.created}>{num(onDay(s.createdAt))}</Fact>
        <Fact label={t.wentLive}>{s.wentLiveAt ? num(onDay(s.wentLiveAt)) : t.never}</Fact>
        {s.status === "draft" && <Fact label={t.step}>{lookup(t.steps, s.step)}{s.stepAt && <> · {num(onDay(s.stepAt))}</>}</Fact>}
        <Fact label={t.lastBooking}>{s.lastBookingAt ? num(onDay(s.lastBookingAt)) : fr.admin.list.none}</Fact>
        <Fact label={t.upcoming}>{num(s.upcoming)}</Fact>
        <Fact label={t.refunds}>{num(s.overdueRefunds)}</Fact>
      </dl>

      <Billing studio={s} />

      <section>
        <h3 className="mb-1 text-[14px] font-medium">{fr.admin.domain.title}</h3>
        <p className="mb-4 max-w-[560px] text-[14px] leading-relaxed text-ink-2">{fr.admin.domain.hint}</p>
        <DomainForm slug={s.slug} domains={domains} />
      </section>

      {s.status !== "draft" && <StatusForm slug={s.slug} status={s.status} />}

      <section>
        <h3 className="mb-3 text-[14px] font-medium">{t.log}</h3>
        {log.length === 0 ? <p className="text-[14px] text-ink-2">{t.logEmpty}</p> : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {log.map((l, i) => (
              <li key={i} className="px-4 py-3">
                <p className="text-[14px]">{lookup(t.actions, l.action)}<LogDetail action={l.action} detail={l.detail} /></p>
                <p className="mt-0.5 text-[13px] text-ink-3"><span className="timecode">{atTime(new Date(l.created_at))}</span> · {l.admin_email ?? (l.action.startsWith("auto_") ? t.automatic : t.formerAdmin)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
