import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { signOut } from "@/app/connexion/actions";
import { fr } from "@/lib/i18n/fr";

export default function DashboardHome() {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{fr.dashboard.title}</h1>
        <form action={signOut}><button className="text-sm text-neutral-600 underline">{fr.auth.signOut}</button></form>
      </div>
      <Suspense fallback={<p className="mt-6 text-neutral-400">…</p>}>
        <StudioList />
      </Suspense>
    </main>
  );
}

async function StudioList() {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/connexion");

  // RLS returns only studios this user is a member of (or all, for a platform admin).
  const { data: studios } = await supabase.from("studios").select("id, slug, name, status").order("name");
  if (!studios?.length) return <p className="mt-6 text-neutral-600">{fr.dashboard.empty}</p>;
  return (
    <ul className="mt-6 divide-y divide-neutral-200 rounded-lg border border-neutral-200">
      {studios.map((s) => (
        <li key={s.id} className="flex items-center justify-between px-4 py-3">
          <span className="font-medium">{s.name}</span>
          <span className="text-sm text-neutral-600">{fr.dashboard[s.status]}</span>
        </li>
      ))}
    </ul>
  );
}
