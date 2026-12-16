import { Suspense } from "react";
import Link from "next/link";
import { Ban, CalendarDays, ChevronsUpDown, Plus, Tag } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { NavLink } from "@/components/nav-link";
import { RecDot } from "@/components/logo";
import { getStudioContext } from "@/lib/dashboard";
import { fr } from "@/lib/i18n/fr";

const t = fr.cal;

export default function StudioLayout({ children, params }: LayoutProps<"/d/[slug]">) {
  return (
    <AppShell sidebar={<Suspense fallback={null}><StudioNav params={params} /></Suspense>}>
      {children}
    </AppShell>
  );
}

async function StudioNav({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getStudioContext(slug);
  const base = `/d/${slug}`;
  return (
    <nav className="space-y-6">
      {/* Studio switcher: a native disclosure, no client JS. */}
      <details className="group relative">
        <summary className="flex h-12 cursor-pointer list-none items-center gap-2 rounded-lg border border-line bg-surface px-3 transition-colors duration-150 ease-studio hover:bg-raised [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 truncate text-[14px] font-medium">
              {ctx.studio.status === "live" && <RecDot />}
              {ctx.studio.name}
            </span>
            <span className="block text-[12px] text-ink-3">{ctx.role === "owner" ? t.owner : t.staff}</span>
          </span>
          <ChevronsUpDown size={16} strokeWidth={1.5} className="text-ink-3" />
        </summary>
        <div className="absolute inset-x-0 top-[52px] z-10 rounded-xl border border-line bg-surface p-1 shadow-[0_8px_24px_rgb(0_0_0/0.08)]">
          {ctx.studios.map((s) => (
            <Link key={s.slug} href={`/d/${s.slug}`} className={`flex h-9 items-center rounded-lg px-2 text-[14px] hover:bg-raised ${s.slug === slug ? "font-medium" : "text-ink-2"}`}>
              {s.name}
            </Link>
          ))}
          <Link href="/d" className="flex h-9 items-center rounded-lg border-t border-line px-2 text-[13px] text-ink-3 hover:bg-raised">{t.allStudios}</Link>
        </div>
      </details>

      <div className="space-y-0.5">
        <NavLink href={base} exact icon={<CalendarDays size={16} strokeWidth={1.5} />}>{t.calendar}</NavLink>
        <NavLink href={`${base}/reservation`} icon={<Plus size={16} strokeWidth={1.5} />}>{t.newBooking}</NavLink>
        <NavLink href={`${base}/blocages`} icon={<Ban size={16} strokeWidth={1.5} />}>{t.blocks}</NavLink>
        <NavLink href={`${base}/tarifs`} icon={<Tag size={16} strokeWidth={1.5} />}>{fr.prices.title}</NavLink>
      </div>
    </nav>
  );
}
