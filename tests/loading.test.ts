import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const files = ["app", "components"].flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx")).map((f) => `${dir}/${f.replaceAll("\\", "/")}`));
const source = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");

describe("loading never looks like an empty page", () => {
  // Nothing is missing while these load: the link and bar only admins get, the rare notices, a call that draws nothing.
  const QUIET = ["AdminLink", "StudioNotices", "AdminBar", "RequestTime"];
  it("a blank fallback is only for what most people never see", () => {
    const blank = files.flatMap((f) => [...source(f).matchAll(/fallback=\{(?:null|<(?:div|p)[^>]*\/>)\}>\s*<(\w+)/g)].map((m) => ({ f, shows: m[1] })));
    expect(blank.filter((b) => !QUIET.includes(b.shows))).toEqual([]);
  });
});

describe("a button that sends a form shows it is working", () => {
  // Plain GET forms (the browser loads a page), and the landing page's own button, which says « Envoi… ».
  const OWN: Record<string, number> = { "app/d/[slug]/reservation/page.tsx": 2, "components/landing/contact.tsx": 1, "components/pending.tsx": 1 };
  it("every submit button is a SubmitButton", () => {
    const plain = files.map((f) => [f, (source(f).match(/<button\b(?:=>|[^>])*>/g) ?? []).filter((b) => !b.includes('type="button"')).length] as const);
    expect(Object.fromEntries(plain.filter(([, n]) => n))).toEqual(OWN);
  });
});
