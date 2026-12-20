import { describe, expect, it } from "vitest";
import { button, card, code, page, sessions, text, ticket, title } from "@/lib/email/parts";

const X = "<b>x</b>";
const live = { label: "Confirmée", reference: "K7P2M9QX", date: "Samedi 9 janvier", time: "14:00–18:00", room: "Studio A",
  left: ["Acompte payé", "15 000 F CFA"] as [string, string], right: ["Total", "50 000 F CFA"] as [string, string] };
const whole = (blocks: string[], from: Parameters<typeof page>[0]["from"] = { name: "Akan Music" }) =>
  page({ locale: "fr", from, preview: "Aperçu", blocks, footer: ["Akan Music"] });

describe("email parts", () => {
  it("escape what people typed", () => {
    const all = [
      ticket({ label: X, reference: X, date: X, time: X, room: X, left: [X, X], right: [X, X] }), title(X), text(X), card([[X, X]]), code(X),
      button(X, `https://a.test/?a=1&b="${X}`), sessions([{ time: X, room: X, guest: X, phone: X, pending: true }], X),
      page({ locale: "fr", from: { name: X, logoUrl: `https://a.test/"${X}` }, preview: X, blocks: [], footer: [X] }),
    ].join("");
    expect(all).not.toContain(X);
    expect(all).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(all).toContain('href="https://a.test/?a=1&amp;b=&quot;');
  });
  it("the wave moves only when the session stands", () => {
    expect(ticket(live)).toContain("/email/onde.gif");
    expect(ticket(live)).toContain('alt=""');
    expect(ticket(live)).not.toContain("line-through");
    const off = ticket({ ...live, void: true });
    expect(off).not.toContain("onde.gif");
    expect(off).toContain("line-through");
  });
  it("the wave has no fixed width: blocked, it would push the email wider than a phone", () =>
    expect(ticket(live).match(/<img[^>]*>/)![0]).toContain('width="100%"'));
  it("uses nothing that Gmail removes", () => {
    const html = whole([ticket(live), title("T"), card([["a", "b"]]), code("482913"), button("Voir", "https://a.test")], "platform");
    expect(html).not.toMatch(/<svg|data:|mask|<script/i);
    for (const src of html.matchAll(/src="([^"]+)"/g)) expect(src[1]).toMatch(/^https?:\/\//);
  });
  it("says who sends it in text, with or without a logo", () => {
    expect(whole([])).toContain("Akan Music");
    expect(whole([])).not.toContain("<img");
    expect(whole([], { name: "Akan Music", logoUrl: "https://a.test/l.webp" })).toContain(">Akan Music<");
    expect(whole([], "platform")).toContain(">Studio Booking<");
  });
  it("lets long words wrap", () => {
    for (const html of [title("x"), text("x"), ticket(live), card([["a", "b"]]), sessions([{ time: "1", room: "r", guest: "g", phone: null, pending: false }], "p")])
      expect(html).toContain("word-break:break-word");
  });
  it("starts with the hidden inbox preview", () => expect(whole([title("T")])).toMatch(/<body[^>]*><div style="display:none[^"]*">Aperçu/));
});

describe("Gmail dark mode", () => {
  const dark = ticket(live);
  const paper = ticket({ ...live, void: true });
  const all = whole([dark, paper, title("Titre"), text("Texte"), card([["Wave", "+225"]]), code("482913"), button("Voir", "https://a.test")], "platform");
  const layered = (html: string, s: string) => new RegExp(`class="gd"[^>]*>(?:(?!</span></span>)[\\s\\S])*${s}`).test(html);
  it("the black ticket's text gets its own colour back (Gmail keeps the black, recolours the text)", () => {
    expect(dark).toContain("background-image:linear-gradient(");
    for (const s of ["Confirmée", "K7P2M9QX", "Samedi 9 janvier", "14:00–18:00", "Studio A", "Acompte payé", "15 000 F CFA", "Total"]) expect(layered(dark, s)).toBe(true);
  });
  it("text on light backgrounds is left to Gmail: the blend would wash it out", () => {
    expect(paper).not.toContain('class="gs"');
    for (const s of ["Titre", "Texte", "Wave", "482913", "Voir", "Studio Booking"]) expect(layered(all.replace(dark, ""), s)).toBe(false);
    expect(all.replace(dark, "")).not.toContain("background-image");
  });
  it("the blend applies only in Gmail (u + .body), so other inboxes are untouched", () => {
    expect(all).toContain('<body class="body"');
    expect(all).toMatch(/u \+ \.body \.gs\{[^}]*mix-blend-mode:screen/);
    expect(all).toMatch(/u \+ \.body \.gd\{[^}]*mix-blend-mode:difference/);
    expect(all.match(/\.g[sd]\{/g)?.length).toBe(all.match(/u \+ \.body \.g[sd]\{/g)?.length);
  });
});
