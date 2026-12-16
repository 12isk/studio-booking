import { Suspense } from "react";
import Link from "next/link";
import { Building2, LogOut } from "lucide-react";
import { createSessionClient } from "@/lib/supabase/server";
import { signOut } from "@/app/connexion/actions";
import { fr } from "@/lib/i18n/fr";
import { Logo } from "@/components/logo";

// App shell: quiet sidebar on the page background, content in an inset panel.
export default function DashboardLayout({ children }: LayoutProps<"/d">) {
  return (
    <div className="flex min-h-dvh bg-[#f4f4f3]">
      <aside className="hidden w-[256px] shrink-0 flex-col px-4 py-4 md:flex">
        <Link href="/d" className="flex h-10 items-center rounded-md px-2"><Logo name={fr.app.name} /></Link>
        <nav className="mt-6">
          <p className="px-2 pb-2 text-[12px] text-ink-3">{fr.shell.studios}</p>
          <Link
            href="/d"
            aria-current="page"
            className="flex h-9 items-center gap-2.5 rounded-lg border border-line bg-surface px-2 text-[14px] font-medium text-ink shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
          >
            <Building2 size={16} strokeWidth={1.5} className="text-ink-2" />
            {fr.dashboard.title}
          </Link>
        </nav>
        <div className="mt-auto border-t border-line pt-4">
          <p className="px-2 pb-2 text-[12px] text-ink-3">{fr.shell.account}</p>
          <Suspense fallback={<div className="h-9" />}>
            <Account />
          </Suspense>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 p-2 md:pl-0">
        <div className="flex min-w-0 flex-1 flex-col rounded-2xl border border-line bg-surface">{children}</div>
      </div>
    </div>
  );
}

async function Account() {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  return (
    <div className="flex items-center gap-2 px-2">
      <span className="min-w-0 flex-1 truncate text-[13px] text-ink-2">{user?.email}</span>
      <form action={signOut}>
        <button
          aria-label={fr.auth.signOut}
          title={fr.auth.signOut}
          className="flex size-8 items-center justify-center rounded-lg text-ink-3 transition-colors duration-150 ease-studio hover:bg-surface hover:text-ink"
        >
          <LogOut size={16} strokeWidth={1.5} />
        </button>
      </form>
    </div>
  );
}
