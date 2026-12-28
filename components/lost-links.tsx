import { ArrowUpRight } from "lucide-react";

/** The ways out of a 404 page: large lines between hairlines, like an index. */
export function LostLinks({ links, className = "" }: { links: { label: string; href: string }[]; className?: string }) {
  return (
    <ul className={`border-b border-line text-[19px] leading-[1.3] tracking-[-0.02em] md:text-[22px] ${className}`}>
      {links.map((l) => (
        <li key={l.href} className="border-t border-line">
          <a href={l.href} className="group flex min-h-14 items-center justify-between gap-4 py-2">
            <span className="underline-offset-4 group-hover:underline">{l.label}</span>
            <ArrowUpRight aria-hidden="true" size={20} strokeWidth={1.5} className="shrink-0 transition-transform duration-150 ease-studio group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </a>
        </li>
      ))}
    </ul>
  );
}
