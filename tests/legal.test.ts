import { readFileSync, readdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { platformPrivacy, platformNotice, platformTerms } from "@/lib/i18n/legal/platform";
import { studioNotice, studioPrivacy, type StudioFacts } from "@/lib/i18n/legal/studio";
import { LegalInput, legalMissing } from "@/lib/legal/input";
import { RETENTION } from "@/lib/legal/retention";
import { fr } from "@/lib/i18n/fr";

const source = (f: string) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const studio: StudioFacts = {
  name: "Élan", country: "FR", contactEmail: "bonjour@elan.test", contactPhone: "+33600000000", address: "1 rue du Test, Paris",
  legalName: "Élan SAS", legalForm: "SAS", legalNumber: "123 456 789 00012", legalAddress: "2 rue du Siège, Paris", director: "Awa Test",
};
const bare: StudioFacts = { ...studio, contactEmail: null, contactPhone: null, address: null, legalName: null, legalForm: null, legalNumber: null, legalAddress: null, director: null };
const all = (doc: unknown) => JSON.stringify(doc);

describe("a studio's pages", () => {
  it("the legal notice shows its registered details", () => {
    const text = all(studioNotice(studio, "fr"));
    for (const v of ["Élan SAS", "SAS", "123 456 789 00012", "2 rue du Siège, Paris", "Awa Test", "SIRET", "Vercel"]) expect(text).toContain(v);
  });
  it("Ivorian studios have an RCCM, their law and their authority", () => {
    const ci = { ...studio, country: "CI" };
    expect(all(studioNotice(ci, "fr"))).toContain("RCCM");
    expect(all(studioPrivacy(ci, "fr"))).toMatch(/2013-450.*ARTCI/);
    expect(all(studioPrivacy(ci, "fr"))).not.toMatch(/CNIL|Stripe/);
  });
  it("French studios have the GDPR, the CNIL and Stripe", () => {
    expect(all(studioPrivacy(studio, "fr"))).toMatch(/RGPD/);
    expect(all(studioPrivacy(studio, "fr"))).toMatch(/CNIL/);
    expect(all(studioPrivacy(studio, "fr"))).toMatch(/Stripe/);
  });
  it.each(["fr", "en"] as const)("nothing filled in: still readable, no empty or null line (%s)", (locale) => {
    for (const doc of [studioNotice(bare, locale), studioPrivacy(bare, locale)]) {
      expect(all(doc)).not.toMatch(/null|undefined|""/);
      expect(all(doc)).toContain("Élan");
    }
  });
  it("English says the same number of things as French", () => {
    for (const make of [studioNotice, studioPrivacy]) {
      expect(make(studio, "en").sections.map((s) => s.blocks.length)).toEqual(make(studio, "fr").sections.map((s) => s.blocks.length));
    }
  });
});

describe("EU law", () => {
  const ci = { ...studio, country: "CI" };
  const identity = { name: "Exemple SARL", form: "SARL", number: "CI-ABJ-1", address: "Abidjan", director: "Awa Test", email: "contact@example.test", law: "ivoirien" as const };
  it.each([["fr", /2016\/679/, /clauses contractuelles types/, /un mois/], ["en", /2016\/679/, /standard contractual clauses/, /one month/]] as const)("every studio's privacy page covers it (%s)", (locale, ...parts) => {
    for (const s of [studio, ci]) for (const part of parts) expect(all(studioPrivacy(s, locale))).toMatch(part);
  });
  it("a guest can turn to the authority of their own EU country", () => {
    for (const s of [studio, ci]) expect(all(studioPrivacy(s, "fr"))).toContain("https://www.edpb.europa.eu");
    expect(all(platformPrivacy(null))).toContain("https://www.edpb.europa.eu");
  });
  it("the platform names its EU representative only when it has one", () => {
    expect(all(platformPrivacy(identity))).not.toContain("Représentant");
    expect(all(platformPrivacy({ ...identity, euRepresentative: "Rep SAS, Paris" }))).toContain("Rep SAS, Paris");
    expect(all(platformNotice({ ...identity, euRepresentative: "Rep SAS, Paris" }))).toContain("Rep SAS, Paris");
  });
  it("the notice says how to report content, the terms cover content and switching", () => {
    expect(all(platformNotice(identity))).toMatch(/2022\/2065/);
    expect(all(platformTerms(identity))).toMatch(/2022\/2065/);
    expect(all(platformTerms(identity))).toMatch(/2023\/2854/);
    expect(all(platformTerms(identity))).toMatch(/article 28/);
  });
});

describe("the text promises what the cleanup does", () => {
  const file = readdirSync("supabase/migrations").find((f) => f.includes("v16_legal"))!;
  const sql = source(`supabase/migrations/${file}`);
  it("same delays in the database", () => {
    for (const interval of [`${RETENTION.guestYears} years`, `${RETENTION.emailMonths} months`, `${RETENTION.codeHours} hours`, `${RETENTION.invitationDays} days`]) {
      expect(sql).toContain(`interval '${interval}'`);
    }
    expect(sql).toContain("cron.schedule('purge-personal-data'");
  });
  it("same delays on the pages", () => {
    expect(all(studioPrivacy(studio, "fr"))).toMatch(/3 ans.*12 mois.*24 heures/);
    expect(all(studioPrivacy(studio, "en"))).toMatch(/3 years.*12 months.*24 hours/);
    expect(all(platformPrivacy(null))).toContain("30 jours");
  });
});

describe("the platform's pages", () => {
  const identity = { name: "Exemple SARL", form: "SARL", number: "CI-ABJ-1", address: "Abidjan", director: "Awa Test", email: "contact@example.test", law: "ivoirien" as const };
  it("privacy works before the company exists, and says so", () => {
    expect(all(platformPrivacy(null))).toContain("pas encore");
    expect(all(platformPrivacy(identity))).toContain("Exemple SARL");
    expect(all(platformPrivacy(identity))).not.toContain("pas encore");
  });
  it("the notice and terms carry the identity", () => {
    expect(all(platformNotice(identity))).toContain("CI-ABJ-1");
    expect(all(platformTerms(identity))).toContain("Exemple SARL");
    expect(all(platformTerms(identity))).toContain("14 jours");
  });
  it.each(["mentions-legales", "conditions"])("/%s is a 404 until the identity is filled in", (page) => {
    expect(source(`app/${page}/page.tsx`)).toMatch(/if \(!PLATFORM_LEGAL\) notFound\(\)/);
  });
});

describe("the owner's details", () => {
  const empty = { legalName: "", legalForm: "", legalNumber: "", legalAddress: "", director: "" };
  it("trims, and an empty field clears", () => {
    expect(LegalInput.parse({ ...empty, legalName: "  Élan   SAS " })).toEqual({
      legal_name: "Élan SAS", legal_form: null, legal_number: null, legal_address: null, legal_director: null,
    });
  });
  it("refuses a text too long for the database", () => expect(LegalInput.safeParse({ ...empty, legalName: "x".repeat(201) }).success).toBe(false));
  it("name, number and address are what a studio must give", () => {
    expect(legalMissing({ legal_name: "a", legal_number: "b", legal_address: "c" })).toBe(false);
    for (const k of ["legal_name", "legal_number", "legal_address"]) expect(legalMissing({ legal_name: "a", legal_number: "b", legal_address: "c", [k]: null })).toBe(true);
  });
});

const ctx = { role: "owner", asAdmin: false, status: "live" };
let reply: { data: object | null; error: object | null };
vi.mock("@/lib/dashboard", () => ({ getStudioContext: async () => ({ role: ctx.role, asAdmin: ctx.asAdmin, studio: { id: "s1", slug: "elan", status: ctx.status } }) }));
vi.mock("@/lib/supabase/server", () => ({ createSessionClient: async () => ({ from: () => ({ select: () => ({ eq: () => ({ single: async () => reply }) }) }) }) }));
const { LegalNotice } = await import("@/app/d/[slug]/studio/legal-notice");
const { LegalPage } = await import("@/components/legal-page");

describe("the dashboard notice", () => {
  const html = async () => renderToStaticMarkup(await LegalNotice({ slug: "elan" })).replace(/&#x27;/g, "'");
  beforeEach(() => {
    Object.assign(ctx, { role: "owner", asAdmin: false, status: "live" });
    reply = { data: { legal_name: null, legal_number: null, legal_address: null }, error: null };
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  it("asks a live studio's owner, with a link", async () => {
    expect(await html()).toContain(fr.legalSettings.notice);
    expect(await html()).toContain('href="/d/elan/studio#mentions"');
  });
  it("is silent once filled in", async () => { reply.data = { legal_name: "a", legal_number: "b", legal_address: "c" }; expect(await html()).toBe(""); });
  it.each([{ role: "staff" }, { asAdmin: true }, { status: "draft" }])("is silent for %o", async (c) => { Object.assign(ctx, c); expect(await html()).toBe(""); });
  it("never breaks the dashboard", async () => { reply = { data: null, error: { message: "no column" } }; expect(await html()).toBe(""); });
});

describe("the page", () => {
  const render = (p: string) => renderToStaticMarkup(createElement(LegalPage, { doc: { title: "T", lead: "L", pictures: ["mic"], sections: [{ title: "S", blocks: [p] }] }, locale: "fr" }));
  it("numbers its chapters and turns [text](address) into links", () => {
    expect(render("Voir [ici](/mes-reservations).")).toMatch(/01.*<a[^>]*href="\/mes-reservations"[^>]*>ici<\/a>\./);
  });
  it("a French colon never starts a line", () => expect(render("Voir : [ici](/x) ?")).toMatch(/Voir\u00a0: <a.*<\/a>\u00a0\?/));
  it("only safe addresses become links", () => expect(render("[x](javascript:alert)")).not.toContain("<a"));
  it("has its pictures, and shows the second one only on long pages", () => {
    for (const doc of [studioNotice(studio, "fr"), studioPrivacy(studio, "fr"), studioPrivacy(studio, "en"), platformPrivacy(null)]) {
      for (const p of doc.pictures) expect(readdirSync("public/legal")).toContain(`${p}.jpg`);
      const html = renderToStaticMarkup(createElement(LegalPage, { doc, locale: "fr" }));
      expect(html.match(/<img/g)).toHaveLength(doc.pictures.length);
    }
  });
  it("the figures are the real delays", () => {
    for (const l of ["fr", "en"] as const) expect(studioPrivacy(studio, l).figures!.map((f) => f[0])).toEqual([RETENTION.guestYears, RETENTION.emailMonths, RETENTION.codeHours].map(String));
  });
  it("is a page of text: no cards, no shadows", () => expect(source("components/legal-page.tsx")).not.toMatch(/bg-surface|shadow|rounded-(xl|2xl)/));
});

describe("guests and owners can find them", () => {
  it.each([
    ["lib/footer.ts", ["/mentions-legales", "/confidentialite"]],
    ["components/studio-home.tsx", ["studioFooter("]],
    ["components/studio-legal.tsx", ["studioFooter("]],
    ["app/s/[host]/reserver/details-form.tsx", ["/confidentialite"]],
    ["app/s/[host]/mes-reservations/page.tsx", ["/confidentialite"]],
    ["app/page.tsx", ["platformFooter(PLATFORM_LEGAL !== null"]],
    ["components/landing/contact.tsx", ["/confidentialite"]],
    ["app/inscription/page.tsx", ["/confidentialite", "PLATFORM_LEGAL &&"]],
  ])("%s", (file, links) => { for (const l of links) expect(source(file)).toContain(l); });
});
