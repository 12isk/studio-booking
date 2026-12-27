import { normalizeHost, parseHost } from "@/lib/host";

/** What /api/domain-check answers, on every address that reaches this app. */
export const DOMAIN_ANSWER = "studio-booking";

/** Pure: the hostname in what was typed or pasted ("https://Reserver.Studio.ci/" too); null when it can't be a studio's own. */
export function parseDomain(raw: string, rootDomain: string): string | null {
  const host = normalizeHost(raw.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, ""));
  if (host.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) return null;
  if (/\.(?:local|localhost|internal|test|invalid|example)$/.test(host)) return null;
  return parseHost(host, rootDomain).kind === "custom" ? host : null;
}

/** Asks the address itself: a right answer means its DNS, its certificate and Vercel are all set. */
export async function domainWorks(hostname: string): Promise<boolean> {
  try {
    const res = await fetch(`https://${hostname}/api/domain-check`, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(8000) });
    return res.status === 200 && (await res.text()) === DOMAIN_ANSWER;
  } catch {
    return false;
  }
}
