"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { LinkWait } from "@/components/pending";

export function NavLink({ href, icon, children, exact = false }: { href: string; icon: ReactNode; children: ReactNode; exact?: boolean }) {
  const path = usePathname();
  const active = exact ? path === href : path === href || path.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex h-9 max-md:h-11 items-center gap-2.5 rounded-lg border px-2 text-[14px] transition-colors duration-150 ease-studio ${
        active
          ? "border-line bg-surface font-medium text-ink shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
          : "border-transparent text-ink-2 hover:bg-hover hover:text-ink"
      }`}
    >
      <span className="flex w-4 justify-center text-ink-3">{icon}<LinkWait /></span>
      {children}
    </Link>
  );
}
