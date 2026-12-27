import { getDictionary } from "@/lib/i18n";
import { fr } from "@/lib/i18n/fr";
import { coverPublicUrl } from "@/lib/studio-page";
import { bookingOpen, type PublicStudio } from "@/lib/tenant";

export type FooterLink = { label: string; href?: string; code?: boolean };
export type FooterProps = { name: string; picture: string; columns: { title: string; links: FooterLink[] }[]; small: FooterLink[]; note?: string };
export type FooterStudio = Pick<PublicStudio, "name" | "locale" | "status" | "contact_email" | "contact_phone" | "address" | "cover_path" | "gallery_paths">;

/** A studio's footer: its own photo (else one of ours), how to book, how to reach it. What is not filled in is left out. */
export function studioFooter(studio: FooterStudio, supabaseUrl: string): FooterProps {
  const t = getDictionary(studio.locale === "en" ? "en" : "fr");
  const photo = studio.gallery_paths[0] ?? studio.cover_path;
  const columns = [
    { title: t.booking.title, links: [...(bookingOpen(studio) ? [{ label: t.studio.bookCta, href: "/reserver" }] : []), { label: t.lookup.link, href: "/mes-reservations" }] },
    {
      title: t.studio.contact,
      links: [
        ...(studio.contact_phone ? [{ label: studio.contact_phone, href: `tel:${studio.contact_phone}`, code: true }] : []),
        ...(studio.contact_email ? [{ label: studio.contact_email, href: `mailto:${studio.contact_email}` }] : []),
      ],
    },
    { title: t.studio.findUs, links: studio.address ? [{ label: studio.address }] : [] },
  ];
  return {
    name: studio.name,
    picture: photo ? coverPublicUrl(supabaseUrl, photo) : "/legal/faders.jpg",
    columns: columns.filter((c) => c.links.length > 0),
    small: [{ label: `© 2026 ${studio.name}` }, { label: t.legal.notice, href: "/mentions-legales" }, { label: t.legal.privacy, href: "/confidentialite" }],
  };
}

/** Studio Booking's own footer. `registered`: the notice and the terms are 404 until the company exists (PLATFORM_LEGAL). */
export function platformFooter(registered: boolean, whatsapp?: string | null): FooterProps {
  const t = fr.landing;
  return {
    name: fr.app.name,
    picture: "/legal/faders.jpg",
    columns: [
      { title: fr.landing.footerStudios, links: [{ label: fr.auth.signIn, href: "/connexion" }, { label: t.contact.code, href: "/inscription" }] },
      { title: fr.studio.contact, links: [{ label: t.contact.button, href: "/#contact" }, ...(whatsapp ? [{ label: "WhatsApp", href: whatsapp }] : [])] },
    ],
    small: [
      { label: `© 2026 ${fr.app.name}` },
      ...(registered ? [{ label: fr.legal.notice, href: "/mentions-legales" }, { label: fr.legal.terms, href: "/conditions" }] : []),
      { label: fr.legal.privacy, href: "/confidentialite" },
    ],
    note: `${t.footer}.`,
  };
}
