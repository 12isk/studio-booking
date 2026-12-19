// A studio's address, <slug>.<root domain>. Small on purpose: the setup form loads it in the browser.
export const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

/** Names the platform keeps for itself. Same list as studios_slug_not_reserved (a test compares them). */
export const RESERVED_SLUGS: readonly string[] = [
  "www", "app", "api", "admin", "mail", "email", "send", "resend", "smtp", "ftp", "ns1", "ns2", "cname", "blog", "help", "aide",
  "support", "status", "demo", "test", "staging", "dev", "docs", "assets", "static", "cdn", "auth", "login", "connexion",
  "inscription", "onboarding", "paiement", "studio", "studios",
];

/** An address made from the studio's name. Empty when the name has nothing to make one from. */
export function suggestSlug(name: string): string {
  const s = name.toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 40).replace(/-+$/, "");
  if (!s) return "";
  return s.length < 3 || RESERVED_SLUGS.includes(s) ? `studio-${s}` : s;
}
