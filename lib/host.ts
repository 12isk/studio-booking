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
