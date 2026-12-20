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
  it("both tickets get a see-through gradient, so Gmail's dark mode still changes the colour under it", () => {
    for (const html of [ticket(live), ticket({ ...live, void: true })]) {
      const layers = [...html.matchAll(/background-image:([^;"]*)/g)].map((m) => m[1]);
      expect(layers.filter((l) => /rgba\(0,0,0,/.test(l))).toHaveLength(1); // the sheen; the notches carry the page's layer
      for (const l of layers) {
        expect(l).toMatch(/^linear-gradient\(/);
        expect(l.match(/#[0-9a-f]{3,6}\b/gi)).toBeNull(); // only rgba(): never an opaque colour
      }
    }
  });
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

describe("page colour in Gmail's dark mode", () => {
  const html = page({ locale: "fr", from: "platform", preview: "p", footer: ["f"], blocks: [ticket(live), card([["a", "b"]])] });
  // What a see-through layer over a base colour looks like, as in light mode.
  const over = (base: string, layer: string) => {
    const [r, g, b, a] = layer.match(/[\d.]+/g)!.map(Number);
    const hex = base.slice(1).match(/../g)!.map((h) => parseInt(h, 16));
    return "#" + hex.map((c, i) => Math.round(c * (1 - a) + [r, g, b][i] * a).toString(16).padStart(2, "0")).join("");
  };
  const layered = (style: string) => {
    const base = style.match(/background-color:(#[0-9a-f]{6})/)?.[1];
    const layer = style.match(/background-image:linear-gradient\((rgba\([^)]*\))/)?.[1];
    return base && layer ? over(base, layer) : null;
  };
  const styles = [...html.matchAll(/style="([^"]*)"/g)].map((m) => m[1]);
  it("the page is white underneath, so Gmail darkens it to its own grey, not olive; the layer makes it stone again", () => {
    const pageStyles = styles.filter((s) => s.includes("#eaeae7") || /background-color:#ffffff;background-image:linear-gradient\(rgba\(45/.test(s));
    expect(pageStyles.length).toBeGreaterThanOrEqual(4); // body, outer table, 2 notches
    for (const s of pageStyles) {
      expect(s).not.toContain("background:#eaeae7");
      expect(layered(s)).toBe("#eaeae7");
    }
  });
  it("cards stay white in light mode, a little lighter than the page in dark mode", () => {
    const cards = styles.filter((s) => s.includes("border-radius:16px"));
    expect(cards).toHaveLength(1);
    expect(layered(cards[0])).toBe("#ffffff");
  });
  it("Outlook, which ignores background images, still gets stone", () => expect(html).toContain('bgcolor="#eaeae7"'));
});
