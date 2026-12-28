import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { createSessionClient } from "@/lib/supabase/server";
import { signOut } from "@/app/connexion/actions";
import { fr } from "@/lib/i18n/fr";
import { Logo } from "@/components/logo";
import { ThemeSwitch } from "@/components/theme-switch";
import { ShellFrame } from "@/components/shell-frame";
import { SubmitButton } from "@/components/pending";
import { Loading, TextBone } from "@/components/skeleton";

// App shell: quiet sidebar on the page background (a drawer on phones), content in an inset panel.
export function AppShell({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  return (
    <ShellFrame
      logo={<Link href="/d" className="flex h-10 items-center rounded-md px-2"><Logo name={fr.app.name} /></Link>}
      sidebar={
        <>
          <div className="mt-6 flex-1 max-md:mt-2">{sidebar}</div>
          <div className="border-t border-line pt-4 max-md:mt-6">
            <div className="flex items-center justify-between px-2 pb-1">
              <p className="text-[12px] text-ink-3">{fr.shell.account}</p>
              <ThemeSwitch />
            </div>
            <Suspense fallback={<Loading><div className="flex h-8 max-md:h-11 items-center px-2"><TextBone className="text-[13px]" width="w-36" /></div></Loading>}>
              <Account />
            </Suspense>
          </div>
        </>
      }
    >
      {children}
    </ShellFrame>
  );
}

async function Account() {
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  return (
    <div className="flex items-center gap-2 px-2">
      <span className="min-w-0 flex-1 truncate text-[13px] text-ink-2">{user?.email}</span>
      <form action={signOut}>
        <SubmitButton
          aria-label={fr.auth.signOut}
          title={fr.auth.signOut}
          className="flex size-8 max-md:size-11 items-center justify-center rounded-lg text-ink-3 transition-colors duration-150 ease-studio hover:bg-surface hover:text-ink"
        >
          <LogOut size={16} strokeWidth={1.5} />
        </SubmitButton>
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
