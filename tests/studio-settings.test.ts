import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RESERVED_SLUGS, StudioIdentity, suggestSlug } from "@/lib/studio-settings";

const typed = { name: "Studio X", slug: "studio-x", country: "CI", contactEmail: "x@example.invalid", contactPhone: "", address: "" };
const parse = (over: object = {}) => StudioIdentity.safeParse({ ...typed, ...over });
const failedField = (over: object) => { const r = parse(over); return r.success ? null : r.error.issues[0].path[0]; };

describe("suggestSlug", () => {
  it.each([
    ["Studio Éléphant & Fils", "studio-elephant-fils"], ["A", "studio-a"], ["Admin", "studio-admin"], ["  Le 22  ", "le-22"],
    ["Cœur d'Afrique", "coeur-d-afrique"], ["!!!", ""],
  ])("%s -> %s", (name, slug) => expect(suggestSlug(name)).toBe(slug));
  it("is always a slug the form accepts", () => {
    expect(failedField({ slug: suggestSlug("Un nom de studio vraiment beaucoup trop long pour une adresse web") })).toBeNull();
  });
});

describe("StudioIdentity", () => {
  it("cleans what was typed", () => {
    expect(parse({ name: "  Studio X ", slug: "Studio-X", contactPhone: "07 07 07 07 07", address: " Cocody " }).data).toEqual({
      name: "Studio X", slug: "studio-x", country: "CI", contactEmail: "x@example.invalid", contactPhone: "+2250707070707", address: "Cocody",
    });
    expect(parse().data).toMatchObject({ contactPhone: null, address: null });
  });
  it("says which field is wrong", () => {
    expect(failedField({ name: "X" })).toBe("name");
    expect(failedField({ slug: "a" })).toBe("slug");
    expect(failedField({ slug: "-studio" })).toBe("slug");
    expect(failedField({ slug: "admin" })).toBe("slug");
    expect(failedField({ country: "SN" })).toBe("country");
    expect(failedField({ contactEmail: "" })).toBe("contactEmail");
    expect(failedField({ contactPhone: "123" })).toBe("contactPhone");
    expect(failedField({ address: "a".repeat(201) })).toBe("address");
  });
});

describe("RESERVED_SLUGS", () => {
  it("is the same list as in the database", () => {
    const sql = readFileSync("supabase/migrations/20261220100000_v10_onboarding.sql", "utf8");
    const list = sql.match(/studios_slug_not_reserved check \(slug not in \(([^)]+)\)/)![1];
    expect([...list.matchAll(/'([^']+)'/g)].map((m) => m[1])).toEqual([...RESERVED_SLUGS]);
  });
});
