// Legal text lives apart from fr.ts and en.ts: client components load those, and this text is long.
/** A paragraph ([text](address) makes a link), a list, or label and value rows. */
export type LegalBlock = string | { list: string[] } | { facts: [label: string, value: string][] };
/** Original renders in public/legal, made for this site: no licence, no credit. */
export type LegalPicture = "mic" | "faders" | "speaker" | "cable";
export type LegalDoc = {
  title: string; lead: string; sections: { title: string; blocks: LegalBlock[] }[];
  /** Under the title, then between two chapters on the long pages. */
  pictures: [LegalPicture, LegalPicture?];
  /** Three numbers worth knowing before reading. */
  figures?: [value: string, label: string][];
};

/** The day the text last changed. Move it with any change of meaning. */
export const LEGAL_UPDATED = "2026-12-27";

/** Rows without a value are left out. */
export const facts = (rows: [string, string | null][]) => ({ facts: rows.filter((r): r is [string, string] => Boolean(r[1])) });

/** The data protection authority of each EU country. */
export const EU_AUTHORITIES = "https://www.edpb.europa.eu/about-edpb/about-edpb/members_en";

/** The site's host, as French law asks for it. Check it on vercel.com/legal when the text is reviewed. */
export const HOST = "Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis";
export const HOST_EN = HOST.replace("États-Unis", "United States");
