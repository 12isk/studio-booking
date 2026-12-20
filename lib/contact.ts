// Contact links for the landing page. The number and address are public settings
// (NEXT_PUBLIC_CONTACT_WHATSAPP, NEXT_PUBLIC_CONTACT_EMAIL); one that is missing or wrong is hidden.
export type ContactLinks = {
  whatsapp: string | null;
  email: { href: string; address: string } | null;
  /** Where the contact button goes without JavaScript. */
  fallback: string;
};

export function contactLinks(s: { whatsapp?: string; email?: string }, t: { subject: string; message: string }): ContactLinks {
  const digits = (s.whatsapp ?? "").replace(/\D/g, "").replace(/^00/, "");
  const address = (s.email ?? "").trim();
  const body = encodeURIComponent(t.message);
  const whatsapp = /^\d{8,15}$/.test(digits) ? `https://wa.me/${digits}?text=${body}` : null;
  const email = /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(address)
    ? { address, href: `mailto:${address}?subject=${encodeURIComponent(t.subject)}&body=${body}` }
    : null;
  return { whatsapp, email, fallback: whatsapp ?? email?.href ?? "/inscription" };
}
