import { describe, expect, it } from "vitest";
import { StudioPageInput, coverObjectPath, coverPublicUrl, coverExtension, galleryObjectPath, roomPhotoObjectPath } from "@/lib/studio-page";

const STUDIO = "5b0d1e2a-0000-4000-8000-00000000a001";

describe("StudioPageInput", () => {
  const parse = (o: Record<string, unknown>) => StudioPageInput(STUDIO).safeParse(o);
  it("trims the tagline and empties it to null", () => {
    expect(parse({ tagline: "  Mix et prod  ", coverPath: "" }).data).toEqual({ tagline: "Mix et prod", coverPath: null, gallery: [], rooms: [] });
    expect(parse({ tagline: "   ", coverPath: "" }).data?.tagline).toBeNull();
  });
  it("caps the tagline at 140 characters", () => {
    expect(parse({ tagline: "a".repeat(141), coverPath: "" }).success).toBe(false);
  });
  it("takes the page's language, and leaves it alone when missing", () => {
    expect(parse({ tagline: "", coverPath: "", locale: "en" }).data?.locale).toBe("en");
    expect(parse({ tagline: "", coverPath: "" }).data?.locale).toBeUndefined();
    expect(parse({ tagline: "", coverPath: "", locale: "de" }).success).toBe(false);
  });
  it("accepts a cover only in the studio's own folder", () => {
    expect(parse({ tagline: "", coverPath: `${STUDIO}/cover-abc.webp` }).success).toBe(true);
    expect(parse({ tagline: "", coverPath: "other-studio/cover.webp" }).success).toBe(false);
    expect(parse({ tagline: "", coverPath: `${STUDIO}/../x.webp` }).success).toBe(false);
  });
});

describe("cover paths", () => {
  it("keeps only image types the bucket takes", () => {
    expect(coverExtension("image/jpeg")).toBe("jpg");
    expect(coverExtension("image/webp")).toBe("webp");
    expect(coverExtension("image/gif")).toBeNull();
  });
  it("builds the object path and the public URL", () => {
    expect(coverObjectPath(STUDIO, "jpg", "k1")).toBe(`${STUDIO}/cover-k1.jpg`);
    expect(coverPublicUrl("https://x.supabase.co/", `${STUDIO}/cover-k1.jpg`)).toBe(`https://x.supabase.co/storage/v1/object/public/branding/${STUDIO}/cover-k1.jpg`);
  });
});

describe("gallery", () => {
  const parse = (gallery: string[]) => StudioPageInput(STUDIO).safeParse({ tagline: "", coverPath: "", gallery });
  it("keeps order and only the studio's gallery files", () => {
    const a = galleryObjectPath(STUDIO, "jpg", "a1"), b = galleryObjectPath(STUDIO, "webp", "b2");
    expect(parse([a, b]).data?.gallery).toEqual([a, b]);
    expect(parse([`${STUDIO}/cover-a1.jpg`]).success).toBe(false);
    expect(parse(["x/gallery-a1.jpg"]).success).toBe(false);
  });
  it("drops duplicates and caps at 12", () => {
    const a = galleryObjectPath(STUDIO, "jpg", "a1");
    expect(parse([a, a]).data?.gallery).toEqual([a]);
    expect(parse(Array.from({ length: 13 }, (_, i) => galleryObjectPath(STUDIO, "jpg", `k${i}`))).success).toBe(false);
  });
});

describe("room photos", () => {
  const ROOM = "5b0d1e2a-0000-4000-8000-00000000b001";
  const parse = (photoPath: string) => StudioPageInput(STUDIO).safeParse({ tagline: "", coverPath: "", rooms: [{ id: ROOM, photoPath }] });
  it("takes a room file from the studio folder, or clears it", () => {
    const path = roomPhotoObjectPath(STUDIO, "jpg", "r1");
    expect(path).toBe(`${STUDIO}/room-r1.jpg`);
    expect(parse(path).data?.rooms).toEqual([{ id: ROOM, photoPath: path }]);
    expect(parse("").data?.rooms).toEqual([{ id: ROOM, photoPath: null }]);
  });
  it("refuses other folders and other kinds of files", () => {
    expect(parse(`${STUDIO}/gallery-r1.jpg`).success).toBe(false);
    expect(parse("other/room-r1.jpg").success).toBe(false);
  });
});

describe("contact email", () => {
  const parse = (o: Record<string, unknown>) => StudioPageInput(STUDIO).safeParse({ tagline: "", coverPath: "", ...o });
  it("trims the address and empties it to null", () => {
    expect(parse({ contactEmail: "  studio@example.com " }).data?.contactEmail).toBe("studio@example.com");
    expect(parse({ contactEmail: "   " }).data?.contactEmail).toBeNull();
  });
  it("leaves the saved address alone when the field is missing", () => {
    const res = parse({});
    expect(res.success).toBe(true);
    expect(res.data?.contactEmail).toBeUndefined();
  });
  it("refuses a bad or too long address", () => {
    expect(parse({ contactEmail: "studio@example" }).success).toBe(false);
    expect(parse({ contactEmail: "Akan Music <studio@example.com>" }).success).toBe(false);
    expect(parse({ contactEmail: `${"a".repeat(60)}@${"b".repeat(60)}.com` }).success).toBe(false);
  });
});
