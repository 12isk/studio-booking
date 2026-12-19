// Pure host parsing, shared by proxy.ts and the studio layout. No I/O here.
export type HostTarget =
  | { kind: "app" }
  | { kind: "slug"; slug: string }
  | { kind: "custom"; hostname: string };

const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

export function normalizeHost(raw: string | null | undefined): string {
  return (raw ?? "").trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

export function parseHost(rawHost: string, rootDomain: string): HostTarget {
  const host = normalizeHost(rawHost);
  const root = normalizeHost(rootDomain);
  if (!host || host === root || host === `www.${root}` || host === `app.${root}`) return { kind: "app" };
  if (host.endsWith(".vercel.app")) return { kind: "app" }; // previews pick a tenant with ?studio=
  if (host.endsWith(`.${root}`)) {
    const slug = host.slice(0, -(root.length + 1));
    return SLUG.test(slug) ? { kind: "slug", slug } : { kind: "app" };
  }
  return { kind: "custom", hostname: host };
}

// Route param from /s/[host]. Malformed percent-encoding means no studio, not a 500.
export function decodeHostParam(raw: string): string | null {
  try {
    return normalizeHost(decodeURIComponent(raw));
  } catch {
    return null;
  }
}

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** Cookie that keeps the previewed studio on a Vercel preview (set by `?studio=<slug>`, cleared by `?studio=off`). */
export const PREVIEW_COOKIE = "preview_studio";
const APP_PATHS = ["/d", "/connexion", "/auth", "/api", "/onboarding", "/inscription", "/invitation", "/admin"];

/** Pure: which studio a Vercel preview request shows. On public paths `?studio=` wins and is remembered, else
 *  the cookie applies. App paths are never rewritten, so the dashboard and sign-in stay reachable. */
export function previewSlug(
  host: string, pathname: string, querySlug: string | null, cookieSlug: string | null,
): { slug: string | null; cookie: "set" | "clear" | "keep" } {
  if (!host.endsWith(".vercel.app")) return { slug: null, cookie: "keep" };
  if (querySlug === "off") return { slug: null, cookie: "clear" };
  // App paths (dashboard, sign-in, API) are never rewritten to a studio site, with or without ?studio=.
  if (APP_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return { slug: null, cookie: "keep" };
  if (querySlug && SLUG.test(querySlug)) return { slug: querySlug, cookie: "set" };
  if (cookieSlug && SLUG.test(cookieSlug)) return { slug: cookieSlug, cookie: "keep" };
  return { slug: null, cookie: "keep" };
}

/** Pure: the studio host a server action or route handler should resolve. On a Vercel preview the Host header is
 *  the preview's, so the previewed studio comes from the cookie. */
export function studioHostFor(host: string, cookieSlug: string | null, rootDomain: string): string {
  if (host.endsWith(".vercel.app") && cookieSlug && SLUG.test(cookieSlug)) return `${cookieSlug}.${normalizeHost(rootDomain)}`;
  return host;
}

/** Pure: the public origin of a studio site. `rawHost` is the request's Host header, read only for the dev port. */
export function studioOrigin(host: string, rawHost: string): string {
  if (host !== "localhost" && !host.endsWith(".localhost")) return `https://${host}`;
  return `http://${host}${rawHost.match(/:\d+$/)?.[0] ?? ""}`;
}
