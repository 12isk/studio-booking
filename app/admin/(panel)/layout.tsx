import { Suspense, type ReactNode } from "react";
import { Building2, KeyRound, Store, Ticket } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { NavLink } from "@/components/nav-link";
import { Loading, NavBones } from "@/components/skeleton";
import { requireAdmin } from "@/lib/admin";
import { fr } from "@/lib/i18n/fr";

const t = fr.admin;

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AppShell sidebar={<Suspense fallback={<Loading><NavBones groups={[3, 1]} /></Loading>}><AdminNav /></Suspense>}>{children}</AppShell>;
}

// The menu shows only to an admin; each page checks for itself too.
async function AdminNav() {
  await requireAdmin();
  return (
    <nav className="space-y-0.5">
      <p className="px-2 pb-2 text-[12px] text-ink-3">{t.title}</p>
      <NavLink href="/admin" exact icon={<Building2 size={16} strokeWidth={1.5} />}>{t.studios}</NavLink>
      <NavLink href="/admin/codes" icon={<Ticket size={16} strokeWidth={1.5} />}>{t.codes}</NavLink>
      <NavLink href="/admin/securite" icon={<KeyRound size={16} strokeWidth={1.5} />}>{t.security}</NavLink>
      <div className="pt-4"><NavLink href="/d" icon={<Store size={16} strokeWidth={1.5} />}>{t.dashboard}</NavLink></div>
    </nav>
  );
}
