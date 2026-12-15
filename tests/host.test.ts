import { describe, expect, it } from "vitest";
import { parseHost } from "@/lib/host";
import { readableOn } from "@/lib/theme";

describe("parseHost", () => {
  const root = "example.app";
  it("app hosts", () => {
    for (const h of ["example.app", "www.example.app", "app.example.app", "x.vercel.app", ""]) expect(parseHost(h, root)).toEqual({ kind: "app" });
  });
  it("studio subdomain, port and case ignored", () => {
    expect(parseHost("Studio-X.example.app:443", root)).toEqual({ kind: "slug", slug: "studio-x" });
  });
  it("custom domains", () => {
    expect(parseHost("reserver.studio-x.fr", root)).toEqual({ kind: "custom", hostname: "reserver.studio-x.fr" });
  });
  it("localhost dev", () => {
    expect(parseHost("demo-abidjan.localhost:3000", "localhost")).toEqual({ kind: "slug", slug: "demo-abidjan" });
    expect(parseHost("localhost:3000", "localhost")).toEqual({ kind: "app" });
  });
});

describe("readableOn", () => {
  it("picks readable text", () => {
    expect(readableOn("#111111")).toBe("#ffffff");
    expect(readableOn("#FFD400")).toBe("#000000");
  });
});
