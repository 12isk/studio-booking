import { z } from "zod";
import { toE164 } from "@/lib/phone";
import { RESERVED_SLUGS, SLUG } from "@/lib/slug";

export { RESERVED_SLUGS, suggestSlug } from "@/lib/slug";
// Hours and rules are in opening-hours.ts and booking-rules.ts: their forms load them in the browser, without the phone library.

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

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/).transform((c) => c.toLowerCase());

/** `""` means no logo. The folder is what branding_owner_write checks on upload. */
export const BrandingInput = (studioId: string) => z.object({
  logoPath: z.union([
    z.literal("").transform(() => null),
    z.string().regex(new RegExp(`^${studioId}/logo-[A-Za-z0-9-]{1,64}\\.(webp|png)$`)),
  ]),
  color: hexColor,
  color2: z.union([z.literal("").transform(() => null), hexColor]), // "" = a plain colour
  angle: z.coerce.number().pipe(z.union([z.literal(90), z.literal(135), z.literal(180)])),
});

export const RoomInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(240).transform(orNull),
});
