import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { getDictionary, type Locale } from "@/lib/i18n";
import { LEGAL_UPDATED, type LegalBlock, type LegalDoc } from "@/lib/i18n/legal/types";

// Editorial, like the studio page: one large quiet title, a lead, then numbered chapters between hairlines.
export function LegalPage({ doc, locale }: { doc: LegalDoc; locale: Locale }) {
  const updated = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(LEGAL_UPDATED));
  return (
    <main className="mx-auto w-full max-w-[1080px] flex-1 px-5 pt-16 pb-20 md:px-10 md:pt-28 md:pb-32">
      <h1 className="rise max-w-[14ch] text-[44px] font-normal leading-[1.02] tracking-[-0.035em] [text-wrap:balance] md:text-[76px]">{doc.title}</h1>
      <p style={{ "--i": 1 } as CSSProperties} className="rise mt-6 max-w-[34ch] text-[18px] leading-snug tracking-[-0.01em] text-ink-2 [text-wrap:pretty] md:mt-8 md:text-[22px]">{doc.lead}</p>
      <p style={{ "--i": 2 } as CSSProperties} className="rise mt-8 text-[14px] text-ink-3">
        {getDictionary(locale).legal.updated} <time dateTime={LEGAL_UPDATED}>{updated}</time>
      </p>
      <div className="mt-14 md:mt-24">
        {doc.sections.map((s, i) => (
          <section key={s.title} className="grid grid-cols-1 gap-6 border-t border-line py-10 md:grid-cols-[280px_minmax(0,1fr)] md:gap-10 md:py-16">
            <div className="flex items-baseline gap-3 md:sticky md:top-24 md:flex-col md:gap-3 md:self-start">
              <span aria-hidden="true" className="timecode text-[12px] text-ink-3">{String(i + 1).padStart(2, "0")}</span>
              <h2 className="text-[22px] font-normal leading-[1.1] tracking-[-0.03em] [text-wrap:balance] md:text-[32px]">{s.title}</h2>
            </div>
            <div className="max-w-[62ch] space-y-5 text-[16px] leading-[1.65] text-ink-2 md:text-[17px]">
              {s.blocks.map((b, j) => <Block key={j} block={b} />)}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}

function Block({ block }: { block: LegalBlock }) {
  if (typeof block === "string") return <p className="[text-wrap:pretty]">{withLinks(block)}</p>;
  if ("list" in block) {
    return (
      <ul className="space-y-3">
        {block.list.map((item) => (
          <li key={item} className="relative pl-6 [text-wrap:pretty] before:absolute before:left-0 before:text-ink-3 before:content-['–']">{withLinks(item)}</li>
        ))}
      </ul>
    );
  }
  return (
    <dl className="divide-y divide-line">
      {block.facts.map(([label, value]) => (
        <div key={label} className="grid gap-x-6 gap-y-0.5 py-3 first:pt-0 sm:grid-cols-[200px_minmax(0,1fr)]">
          <dt className="text-[14px] leading-[1.9] text-ink-3">{label}</dt>
          <dd className="text-ink [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const LINK = /\[([^\]]+)\]\(((?:\/|https:\/\/|mailto:)[^)\s]*)\)/g;
export const legalLink = "text-ink underline decoration-ink-3 underline-offset-4 transition-colors duration-150 ease-studio hover:decoration-ink";

function withLinks(raw: string): ReactNode[] {
  // French puts a space before these marks: keep it from breaking the line.
  const text = raw.replace(/ (?=[:;?!])/g, "\u00a0");
  const out: ReactNode[] = [];
  let from = 0;
  for (const m of text.matchAll(LINK)) {
    out.push(text.slice(from, m.index));
    out.push(m[2].startsWith("/")
      ? <Link key={m.index} href={m[2]} className={legalLink}>{m[1]}</Link>
      : <a key={m.index} href={m[2]} className={legalLink}>{m[1]}</a>);
    from = m.index + m[0].length;
  }
  return [...out, text.slice(from)];
}
