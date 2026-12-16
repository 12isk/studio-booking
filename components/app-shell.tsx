import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { createSessionClient } from "@/lib/supabase/server";
import { signOut } from "@/app/connexion/actions";
import { fr } from "@/lib/i18n/fr";
import { Logo } from "@/components/logo";

// App shell: quiet sidebar on the page background, content in an inset panel.
export function AppShell({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh bg-[#f4f4f3]">
      <aside className="sticky top-0 hidden h-dvh w-[256px] shrink-0 flex-col px-4 py-4 md:flex">
        <Link href="/d" className="flex h-10 items-center rounded-md px-2"><Logo name={fr.app.name} /></Link>
        <div className="mt-6 flex-1">{sidebar}</div>
        <div className="border-t border-line pt-4">
          <p className="px-2 pb-2 text-[12px] text-ink-3">{fr.shell.account}</p>
          <Suspense fallback={<div className="h-8" />}>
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

export function PageHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-2">
      <h1 className="text-[15px] font-medium">{title}</h1>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
