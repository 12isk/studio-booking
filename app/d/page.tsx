import { Suspense } from "react";
import { Building2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { NavLink } from "@/components/nav-link";
import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { signOut } from "@/app/connexion/actions";
import { fr } from "@/lib/i18n/fr";
import { StudioTable, type StudioRow } from "@/components/studio-table";
import { env } from "@/lib/env";

export default function DashboardHome() {
  return (
    <AppShell
      sidebar={
        <nav>
          <p className="px-2 pb-2 text-[12px] text-ink-3">{fr.shell.studios}</p>
          <NavLink href="/d" exact icon={<Building2 size={16} strokeWidth={1.5} />}>{fr.dashboard.title}</NavLink>
        </nav>
      }
    >
      <header className="flex h-14 items-center justify-between border-b border-line px-6">
        <h1 className="text-[15px] font-medium">{fr.dashboard.title}</h1>
        <form action={signOut} className="md:hidden">
          <button className="text-[13px] text-ink-2">{fr.auth.signOut}</button>
        </form>
      </header>
      <main className="w-full max-w-[1440px] px-6 py-8 md:px-8">
        <Suspense fallback={<div className="h-24 rounded-xl border border-line" />}>
          <StudioList />
        </Suspense>
        <p className="mt-6 text-[13px] text-ink-3">{fr.shell.hint}</p>
      </main>
    </AppShell>
  );
}

async function StudioList() {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");

  // RLS returns only studios this user is a member of (or all, for a platform admin).
  const { data: studios } = await supabase.from("studios").select("id, slug, name, status").order("name");
  if (!studios?.length) return <p className="text-[14px] text-ink-2">{fr.dashboard.empty}</p>;
  return <StudioTable studios={studios as StudioRow[]} rootDomain={env.rootDomain} />;
}
