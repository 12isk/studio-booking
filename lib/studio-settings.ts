import { z } from "zod";
import { toE164 } from "@/lib/phone";
import { RESERVED_SLUGS, SLUG } from "@/lib/slug";

export { RESERVED_SLUGS, suggestSlug } from "@/lib/slug";

// What owners type in the setup and on the settings pages. Pure, so it is unit tested.

const orNull = (v: string) => v || null;

export const StudioIdentity = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().toLowerCase().regex(SLUG).refine((s) => !RESERVED_SLUGS.includes(s), { message: "slug_reserved" }),
  country: z.enum(["FR", "CI"]),
  contactEmail: z.string().trim().pipe(z.email().max(120)),
  contactPhone: z.string().trim().max(24),
  address: z.string().trim().max(200).transform(orNull),
}).transform((s, ctx) => {
  const contactPhone = s.contactPhone ? toE164(s.contactPhone, s.country) : null;
  if (s.contactPhone && !contactPhone) ctx.addIssue({ code: "custom", path: ["contactPhone"], message: "invalid" });
  return { ...s, contactPhone };
});
export type StudioIdentity = z.infer<typeof StudioIdentity>;
