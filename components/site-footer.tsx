import Image from "next/image";
import Link from "next/link";
import type { FooterLink, FooterProps } from "@/lib/footer";

// Like the back page of a music magazine: a black and white picture in the left corner, short columns of links,
// then the name in very large type with the small print beside it.
export function SiteFooter({ name, picture, columns, small, note, wrap = "mx-auto w-full max-w-[1080px] px-5 md:px-10", className = "" }: FooterProps & { wrap?: string; className?: string }) {
  // A long name gets a smaller size, so it stays on one line on a phone too (about 0.5em a letter).
  const size = `min(${(88 / (Math.max(name.length, 8) * 0.5)).toFixed(1)}vw, 104px)`;
  return (
    <footer className={`border-t border-line bg-stone text-ink ${className}`}>
      <div className={`${wrap} pt-5 pb-6 md:pt-8 md:pb-8`}>
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:gap-8">
          <div className="md:col-span-4">
            <div className="relative aspect-[4/3] w-[62%] overflow-hidden bg-line md:w-full">
              <Image src={picture} alt="" fill quality={70} sizes="(min-width: 768px) 340px, 62vw" className="object-cover object-center grayscale" />
            </div>
            {note && <p className="mt-3 max-w-[30ch] text-[14px] leading-[1.4] text-ink-2">{note}</p>}
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-9 md:col-span-7 md:col-start-6 md:flex md:gap-12">
            {columns.map((c) => (
              <div key={c.title} className="min-w-0 md:flex-1">
                <h2 className="text-[11px] uppercase leading-[1.4] tracking-[0.01em] text-ink-2">{c.title}</h2>
                <ul className="mt-2 text-[17px] leading-[1.3] tracking-[-0.02em]">
                  {c.links.map((l) => <li key={l.label}><Item link={l} className="min-h-11 py-1 md:min-h-8" /></li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-16 flex flex-col gap-5 md:mt-28 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          <p style={{ fontSize: size }} className="-ml-[0.05em] font-semibold leading-[0.9] tracking-[-0.065em] [overflow-wrap:anywhere]">{name}</p>
          <ul className="flex flex-wrap gap-x-4 text-[11px] uppercase leading-[1.4] text-ink-2 lg:shrink-0 lg:justify-end">
            {small.map((l) => <li key={l.label}><Item link={l} className="min-h-11 md:min-h-0" /></li>)}
          </ul>
        </div>
      </div>
    </footer>
  );
}

function Item({ link, className }: { link: FooterLink; className: string }) {
  const cls = `inline-flex max-w-full items-center [overflow-wrap:anywhere] ${link.code ? "timecode text-[15px]" : ""} ${className}`;
  const hover = "underline-offset-4 transition-colors duration-150 ease-studio hover:underline";
  // A long email address breaks after its @.
  const [before, after] = link.label.split("@");
  const text = after ? <span>{before}@<wbr />{after}</span> : link.label;
  if (!link.href) return <span className={cls}>{text}</span>;
  return link.href.startsWith("/")
    ? <Link href={link.href} className={`${cls} ${hover}`}>{text}</Link>
    : <a href={link.href} className={`${cls} ${hover}`}>{text}</a>;
}
