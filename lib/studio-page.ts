import { z } from "zod";

// The studio's public page settings: tagline, contact email, and photos in the public branding bucket.

const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export const COVER_TYPES = Object.keys(TYPES);
export const COVER_MAX_BYTES = 5 * 1024 * 1024; // same as the bucket's file_size_limit

export const coverExtension = (mime: string): string | null => TYPES[mime as keyof typeof TYPES] ?? null;

/** branding/<studioId>/cover-<key>.<ext>: the folder is what branding_owner_write checks. */
export const coverObjectPath = (studioId: string, ext: string, key: string) => `${studioId}/cover-${key}.${ext}`;

export const galleryObjectPath = (studioId: string, ext: string, key: string) => `${studioId}/gallery-${key}.${ext}`;
export const roomPhotoObjectPath = (studioId: string, ext: string, key: string) => `${studioId}/room-${key}.${ext}`;
export const GALLERY_MAX = 12; // same as studios_gallery_size

export const coverPublicUrl = (supabaseUrl: string, path: string) =>
  `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/branding/${path}`;

export const StudioPageInput = (studioId: string) => z.object({
  tagline: z.string().trim().max(140).transform((v) => v || null),
  // Shown on the public page and used for the studio's notices. "" clears it; a missing field leaves it unchanged.
  contactEmail: z.string().trim().pipe(z.union([
    z.literal("").transform(() => null),
    z.email().max(120),
  ])).optional(),
  // The language guests see. A missing field leaves it unchanged.
  locale: z.enum(["fr", "en"]).optional(),
  coverPath: z.union([
    z.literal("").transform(() => null),
    z.string().regex(new RegExp(`^${studioId}/cover-[A-Za-z0-9-]{1,64}\\.(jpg|png|webp)$`)),
  ]),
  gallery: z.array(z.string().regex(new RegExp(`^${studioId}/gallery-[A-Za-z0-9-]{1,64}\\.(jpg|png|webp)$`)))
    .max(GALLERY_MAX).default([]).transform((list) => [...new Set(list)]),
  // One photo per room ("" clears it). Which rooms belong to the studio is checked in the action.
  rooms: z.array(z.object({
    id: z.uuid(),
    photoPath: z.union([
      z.literal("").transform(() => null),
      z.string().regex(new RegExp(`^${studioId}/room-[A-Za-z0-9-]{1,64}\\.(jpg|png|webp)$`)),
    ]),
  })).max(50).default([]),
});
