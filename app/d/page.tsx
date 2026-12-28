import { Suspense } from "react";
import Link from "next/link";
import { Building2, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { NavLink } from "@/components/nav-link";
import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { fr } from "@/lib/i18n/fr";
import { StudioTable } from "@/components/studio-table";
import { primaryBtn } from "@/components/form-bits";
import { Loading, RowBones } from "@/components/skeleton";
import { listMyStudios } from "@/lib/my-studios";
import { env } from "@/lib/env";
import { adminState } from "@/lib/admin";

export default function DashboardHome() {
  return (
    <AppShell
      sidebar={
        <nav>
          <p className="px-2 pb-2 text-[12px] text-ink-3">{fr.shell.studios}</p>
          <NavLink href="/d" exact icon={<Building2 size={16} strokeWidth={1.5} />}>{fr.dashboard.title}</NavLink>
          <Suspense fallback={null}><AdminLink /></Suspense>
        </nav>
      }
    >
      <header className="flex h-14 items-center justify-between border-b border-line px-6">
        <h1 className="text-[15px] font-medium">{fr.dashboard.title}</h1>
      </header>
      <main className="w-full max-w-[1440px] px-6 py-8 md:px-8">
        <Suspense fallback={<Loading><RowBones rows={2} sub={false} row="h-12 px-4" /></Loading>}>
          <StudioList />
        </Suspense>
        <p className="mt-6 text-[13px] text-ink-3">{fr.shell.hint}</p>
      </main>
    </AppShell>
  );
}

async function AdminLink() {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || (await adminState(supabase)) === "none") return null;
  return <NavLink href="/admin" icon={<ShieldCheck size={16} strokeWidth={1.5} />}>{fr.admin.title}</NavLink>;
}

async function StudioList() {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");

  const studios = await listMyStudios(supabase, user.id);
  if (!studios.length) {
    return (
      <div className="flex flex-wrap items-center gap-4">
        <p className="text-[14px] text-ink-2">{fr.dashboard.empty}</p>
        <Link href="/onboarding" className={primaryBtn}>{fr.landing.createStudio}</Link>
      </div>
    );
  }
  return <StudioTable studios={studios} rootDomain={env.rootDomain} />;
}
