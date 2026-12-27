import Image from "next/image";
import Link from "next/link";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { getDictionary, type Locale } from "@/lib/i18n";
import { LEGAL_UPDATED, type LegalBlock, type LegalDoc, type LegalPicture } from "@/lib/i18n/legal/types";

// Editorial, like a printed spread: a huge title, a black and white picture, one large statement, three figures
// between hairlines, then numbered chapters.
const label = "timecode text-[11px] uppercase leading-[1.45] text-ink-3 md:text-[12px]";
const mark = (i: number) => `(${String(i).padStart(2, "0")})`;

export function LegalPage({ doc, locale }: { doc: LegalDoc; locale: Locale }) {
  const updated = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(LEGAL_UPDATED));
  const [first, ...rest] = doc.title.split(" ");
  const [picture, second] = doc.pictures;
  const middle = Math.ceil(doc.sections.length / 2);
  // The last sentence of the lead is quieter, like the end of a breath.
  const cut = doc.lead.slice(0, -1).lastIndexOf(". ") + 1;
  return (
    <main className="mx-auto w-full max-w-[1080px] flex-1 px-5 pt-10 pb-20 md:px-10 md:pt-16 md:pb-32">
      <h1 className="rise text-[clamp(40px,13.6vw,148px)] font-medium leading-[0.92] tracking-[-0.055em]">
        {first}{rest.length > 0 && <>{" "}<span className="block text-right">{rest.join(" ")}</span></>}
      </h1>
      <figure style={{ "--i": 1 } as CSSProperties} className="rise mt-6 md:mt-10">
        <Picture name={picture} preload className="aspect-[4/3] md:aspect-[2/1]" />
        <figcaption className={`mt-3 ${label}`}>
          {getDictionary(locale).legal.updated} <time dateTime={LEGAL_UPDATED}>{updated}</time>
        </figcaption>
      </figure>

      <p className="mt-20 max-w-[22ch] text-[32px] font-medium leading-[1.06] tracking-[-0.045em] [text-wrap:pretty] md:mt-36 md:text-[64px]">
        {cut > 0 ? <>{doc.lead.slice(0, cut)}<span className="text-ink-3">{doc.lead.slice(cut)}</span></> : doc.lead}
      </p>

      {doc.figures && (
        <dl className="mt-12 grid grid-cols-3 border-t border-line pt-8 md:mt-20 md:pt-12">
          {doc.figures.map(([value, text]) => (
            <div key={text} className="flex flex-col-reverse justify-between gap-8 border-l border-line px-3 first:border-l-0 first:pl-0 last:pr-0 md:gap-16 md:px-8">
              <dt className={`${label} [overflow-wrap:anywhere] [hyphens:auto]`}>{text}</dt>
              <dd className="text-[44px] font-medium leading-none tracking-[-0.05em] md:text-[96px]">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mt-20 md:mt-36">
        {doc.sections.map((s, i) => (
          <Fragment key={s.title}>
            {second && i === middle && <Picture name={second} className="mb-16 aspect-[4/3] md:mb-28 md:aspect-[2/1]" />}
            <section className="border-t border-line pt-4 pb-16 md:pb-28">
              <div aria-hidden="true" className={`flex justify-between gap-6 ${label}`}><span>{mark(i + 1)}</span><span>{doc.title}</span></div>
              <div className="mt-10 grid grid-cols-1 gap-7 md:mt-16 md:grid-cols-12 md:gap-10">
                <h2 className="text-[34px] font-medium leading-[1.02] tracking-[-0.045em] [text-wrap:balance] md:col-span-5 md:text-[52px]">{s.title}</h2>
                <div className="max-w-[62ch] space-y-5 text-[16px] leading-[1.5] tracking-[-0.01em] text-ink-2 md:col-span-7 md:text-[18px]">
                  {s.blocks.map((b, j) => <Block key={j} block={b} />)}
                </div>
              </div>
            </section>
          </Fragment>
        ))}
      </div>
    </main>
  );
}

/** Decorative, so no alt text. */
function Picture({ name, className, preload }: { name: LegalPicture; className: string; preload?: boolean }) {
  return (
    <div className={`relative overflow-hidden bg-stone-deep ${className}`}>
      <Image src={`/legal/${name}.jpg`} alt="" fill quality={70} preload={preload} sizes="(min-width: 1080px) 1000px, 100vw" className="object-cover object-center" />
    </div>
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
    <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
      {block.facts.map(([name, value]) => (
        <div key={name}>
          <dt className="text-[13px] leading-[1.4] text-ink-3">{name}</dt>
          <dd className="text-[18px] font-medium leading-[1.25] tracking-[-0.02em] text-ink [overflow-wrap:anywhere] md:text-[20px]">{value}</dd>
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
