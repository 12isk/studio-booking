import { Suspense } from "react";
import Link from "next/link";
import { Ban, Banknote, CalendarDays, CalendarSync, ChevronsUpDown, Clock, CreditCard, DoorOpen, Plus, ScrollText, Tag, Store, Undo2, Users } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { NavLink } from "@/components/nav-link";
import { RecDot } from "@/components/logo";
import { getStudioContext } from "@/lib/dashboard";
import { countPendingDeposits } from "@/lib/pending-deposits";
import { countPendingRequests } from "@/lib/requests";
import { countRefundTasks } from "@/lib/refund-queue";
import { brandOf, dashboardBrandCss } from "@/lib/theme";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";

const t = fr.cal;

export default function StudioLayout({ children, params }: LayoutProps<"/d/[slug]">) {
  return (
    <AppShell sidebar={<Suspense fallback={null}><StudioNav params={params} /></Suspense>}>
      <Suspense fallback={null}><StudioNotices params={params} /></Suspense>
      {children}
    </AppShell>
  );
}

async function StudioNotices({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { studio, asAdmin } = await getStudioContext(slug);
  return (
    <div className="overflow-hidden rounded-t-[15px] empty:hidden">
      {asAdmin && (
        <div className="flex items-center justify-between gap-4 bg-ink px-6 text-[14px] text-on-ink">
          <p className="py-2.5">{fill(fr.admin.support.banner, { studio: studio.name })}</p>
          <Link href={`/admin/studios/${slug}`} className="inline-flex h-11 shrink-0 items-center underline underline-offset-4">{fr.admin.support.leave}</Link>
        </div>
      )}
      {studio.status === "suspended" && (
        <p role="status" className="border-b border-line bg-raised px-6 py-3 text-[14px]">{fr.closed.dashboard}</p>
      )}
    </div>
  );
}

async function StudioNav({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getStudioContext(slug);
  const base = `/d/${slug}`;
  const [pending, requests, refunds] = await Promise.all([
    countPendingDeposits(ctx.studio.id), countPendingRequests(ctx.studio.id), countRefundTasks(ctx.studio.id),
  ]);
  return (
    <nav data-brand-of={slug} className="space-y-6">
      <style dangerouslySetInnerHTML={{ __html: dashboardBrandCss(ctx.studio.slug, brandOf(ctx.studio)) }} />
      {/* Studio switcher: a native disclosure, no client JS. */}
      <details className="group relative">
        <summary className="flex h-12 cursor-pointer list-none items-center gap-2 rounded-lg border border-line bg-surface px-3 transition-colors duration-150 ease-studio hover:bg-raised [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 truncate text-[14px] font-medium">
              {ctx.studio.status === "live" && <RecDot />}
              {ctx.studio.name}
            </span>
            <span className="block text-[12px] text-ink-3">{ctx.asAdmin ? fr.admin.support.role : ctx.role === "owner" ? t.owner : t.staff}</span>
          </span>
          <ChevronsUpDown size={16} strokeWidth={1.5} className="text-ink-3" />
        </summary>
        <div className="absolute inset-x-0 top-[52px] z-10 rounded-xl border border-line bg-surface p-1 shadow-[0_8px_24px_rgb(0_0_0/0.08)]">
          {ctx.studios.map((s) => (
            <Link key={s.slug} href={`/d/${s.slug}`} className={`flex h-9 max-md:h-11 items-center rounded-lg px-2 text-[14px] hover:bg-raised ${s.slug === slug ? "font-medium" : "text-ink-2"}`}>
              {s.name}
            </Link>
          ))}
          <Link href="/d" className="flex h-9 max-md:h-11 items-center rounded-lg border-t border-line px-2 text-[13px] text-ink-3 hover:bg-raised">{t.allStudios}</Link>
        </div>
      </details>

      {ctx.studio.status === "draft" && ctx.role === "owner" && (
        <Link href={`/onboarding/${slug}/${ctx.studio.onboarding_step}`} className="flex h-9 max-md:h-11 items-center justify-center rounded-lg brand-fill px-3 text-[14px] font-medium transition-colors duration-150 ease-studio hover:brand-fill-hover">
          {fr.onboarding.resume}
        </Link>
      )}

      <div className="space-y-0.5">
        <NavLink href={base} exact icon={<CalendarDays size={16} strokeWidth={1.5} />}>
          {t.calendar}{requests > 0 && <span className="timecode ml-auto pl-2 text-[12px] text-ink-3">{requests}</span>}
        </NavLink>
        {!ctx.asAdmin && <NavLink href={`${base}/agenda`} icon={<CalendarSync size={16} strokeWidth={1.5} />}>{fr.agenda.title}</NavLink>}
        <NavLink href={`${base}/acomptes`} icon={<Banknote size={16} strokeWidth={1.5} />}>
          {fr.deposits.title}{pending > 0 && <span className="timecode ml-auto pl-2 text-[12px] text-ink-3">{pending}</span>}
        </NavLink>
        <NavLink href={`${base}/remboursements`} icon={<Undo2 size={16} strokeWidth={1.5} />}>
          {fr.refunds.title}{refunds > 0 && <span className="timecode ml-auto pl-2 text-[12px] text-ink-3">{refunds}</span>}
        </NavLink>
        <NavLink href={`${base}/reservation`} icon={<Plus size={16} strokeWidth={1.5} />}>{t.newBooking}</NavLink>
        <NavLink href={`${base}/blocages`} icon={<Ban size={16} strokeWidth={1.5} />}>{t.blocks}</NavLink>
      </div>

      {/* Settings, apart from the day-to-day pages. */}
      <div className="space-y-0.5">
        <NavLink href={`${base}/salles`} icon={<DoorOpen size={16} strokeWidth={1.5} />}>{fr.rooms.title}</NavLink>
        <NavLink href={`${base}/tarifs`} icon={<Tag size={16} strokeWidth={1.5} />}>{fr.prices.title}</NavLink>
        {ctx.role === "owner" && (
          <>
            <NavLink href={`${base}/horaires`} icon={<Clock size={16} strokeWidth={1.5} />}>{fr.hours.title}</NavLink>
            <NavLink href={`${base}/regles`} icon={<ScrollText size={16} strokeWidth={1.5} />}>{fr.rules.title}</NavLink>
          </>
        )}
        <NavLink href={`${base}/studio`} icon={<Store size={16} strokeWidth={1.5} />}>{fr.studioPage.title}</NavLink>
        {ctx.role === "owner" && (
          <>
            <NavLink href={`${base}/paiement`} icon={<CreditCard size={16} strokeWidth={1.5} />}>{fr.payment.title}</NavLink>
            <NavLink href={`${base}/equipe`} icon={<Users size={16} strokeWidth={1.5} />}>{fr.team.title}</NavLink>
          </>
        )}
      </div>
    </nav>
  );
}
