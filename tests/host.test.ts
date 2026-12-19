import { describe, expect, it } from "vitest";
import { parseHost, previewSlug, studioOrigin } from "@/lib/host";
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

describe("studioOrigin", () => {
  it("is https on real domains and ignores the port", () => {
    expect(studioOrigin("akan.studio.12isk.xyz", "akan.studio.12isk.xyz")).toBe("https://akan.studio.12isk.xyz");
    expect(studioOrigin("akan.studio.12isk.xyz", "preview.vercel.app")).toBe("https://akan.studio.12isk.xyz");
  });
  it("keeps http and the dev port on localhost", () => {
    expect(studioOrigin("sandbox-paris.localhost", "sandbox-paris.localhost:3000")).toBe("http://sandbox-paris.localhost:3000");
    expect(studioOrigin("sandbox-paris.localhost", "sandbox-paris.localhost")).toBe("http://sandbox-paris.localhost");
  });
  it("is not fooled by a host that only contains localhost", () => {
    expect(studioOrigin("localhost.example.com", "localhost.example.com:3000")).toBe("https://localhost.example.com");
  });
});

describe("previewSlug", () => {
  it.each(["/inscription", "/invitation/abc", "/onboarding", "/d"])("keeps %s on the app, whatever studio is previewed", (path) => {
    expect(previewSlug("x.vercel.app", path, null, "demo-abidjan").slug).toBeNull();
  });
});
