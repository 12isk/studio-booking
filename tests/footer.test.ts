import { existsSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { platformFooter, studioFooter, type FooterProps, type FooterStudio } from "@/lib/footer";
import { SiteFooter } from "@/components/site-footer";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/env", () => ({ env: { rootDomain: "studio.test", supabaseUrl: "https://db.test" } }));

const studio: FooterStudio = {
  name: "Élan", locale: "fr", status: "live", contact_email: "a@elan.test", contact_phone: "+33600000000", address: "1 rue du Test", cover_path: "s/cover.jpg", gallery_paths: ["s/g1.jpg"],
};
const html = (p: FooterProps) => renderToStaticMarkup(createElement(SiteFooter, p));

describe("a studio's footer", () => {
  it("has booking, contact, address and legal links", () => {
    const out = html(studioFooter(studio, "https://db.test"));
    for (const s of ['href="/reserver"', 'href="/mes-reservations"', 'href="tel:+33600000000"', 'href="mailto:a@elan.test"', "1 rue du Test", 'href="/mentions-legales"', 'href="/confidentialite"', "Élan"]) expect(out).toContain(s);
  });
  it("shows the studio's own photo, else one of ours", () => {
    expect(studioFooter(studio, "https://db.test").picture).toContain("s/g1.jpg");
    expect(studioFooter({ ...studio, gallery_paths: [] }, "https://db.test").picture).toContain("s/cover.jpg");
    const ours = studioFooter({ ...studio, gallery_paths: [], cover_path: null }, "https://db.test").picture;
    expect(existsSync(`public${ours}`)).toBe(true);
  });
  it("leaves out what is not filled in", () => {
    const f = studioFooter({ ...studio, contact_email: null, contact_phone: null, address: null }, "https://db.test");
    expect(f.columns).toHaveLength(1);
    expect(html(f)).not.toMatch(/null|undefined|mailto:|tel:/);
  });
  it("a suspended studio has no booking link, but guests still find theirs", () => {
    const out = html(studioFooter({ ...studio, status: "suspended" }, "https://db.test"));
    expect(out).not.toContain('href="/reserver"');
    expect(out).toContain('href="/mes-reservations"');
  });
  it("follows the studio's language", () => expect(html(studioFooter({ ...studio, locale: "en" }, "https://db.test"))).toContain("Privacy"));
});

describe("the platform's footer", () => {
  it("links the notice and terms only once they exist", () => {
    const out = html(platformFooter(false));
    expect(out).toContain('href="/confidentialite"');
    expect(out).not.toMatch(/mentions-legales|conditions/);
    expect(html(platformFooter(true))).toMatch(/mentions-legales.*conditions/);
  });
  it("its picture exists", () => expect(existsSync(`public${platformFooter(false).picture}`)).toBe(true));
});
