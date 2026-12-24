import { beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, first, type Call, type Reply } from "./fake-db";
import { fitWithin, logoObjectPath } from "@/lib/logo";
import { BrandingInput, RoomInput } from "@/lib/studio-settings";

let db: ReturnType<typeof fakeDb>;
let role = "owner";
const removed: string[][] = [];
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/studio-cache", () => ({ revalidateStudioHosts: vi.fn(), expireStudioHosts: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSessionClient: async () => ({ ...db.client, storage: { from: () => ({ remove: async (p: string[]) => { removed.push(p); return {}; } }) } }),
}));
vi.mock("@/lib/dashboard", () => ({ getStudioContext: async () => ({ role, studio: { id: STUDIO, slug: "studio-x" } }) }));
vi.mock("@/app/onboarding/actions", () => ({ completeStep: vi.fn() }));
const { completeStep } = await import("@/app/onboarding/actions");
const { expireStudioHosts, revalidateStudioHosts } = await import("@/lib/studio-cache");
const { saveRoom, toggleRoom } = await import("@/app/d/[slug]/salles/actions");
const { saveBranding } = await import("@/app/d/[slug]/studio/branding-actions");

const STUDIO = "11111111-1111-4111-8111-111111111111";
const ROOM = "22222222-2222-4222-8222-222222222222";
const idle = { status: "idle" } as const;
const use = (respond: (c: Call) => Reply = () => ({})) => { db = fakeDb(respond); };
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

beforeEach(() => { use(); role = "owner"; removed.length = 0; vi.clearAllMocks(); vi.spyOn(console, "error").mockImplementation(() => {}); });

describe("logo", () => {
  it("shrinks to fit, never grows", () => {
    expect(fitWithin(1000, 500, 256)).toEqual({ w: 256, h: 128 });
    expect(fitWithin(100, 80, 256)).toEqual({ w: 100, h: 80 });
    expect(fitWithin(5000, 5, 256)).toEqual({ w: 256, h: 1 });
  });
});

describe("BrandingInput", () => {
  const ok = (logoPath: string, color = "#AB12ef") => BrandingInput(STUDIO).safeParse({ logoPath, color, color2: "", angle: "135" });
  it("takes this studio's own logo, or none", () => {
    expect(ok(logoObjectPath(STUDIO, "webp", "k1")).data).toEqual({ logoPath: `${STUDIO}/logo-k1.webp`, color: "#ab12ef", color2: null, angle: 135 });
    expect(ok(logoObjectPath(STUDIO, "png", "k1")).success).toBe(true);
    expect(ok("").data?.logoPath).toBeNull();
  });
  it("refuses another studio's folder, an SVG, and a colour that isn't one", () => {
    expect(ok(`${ROOM}/logo-k1.webp`).success).toBe(false);
    expect(ok(`${STUDIO}/logo-k1.svg`).success).toBe(false);
    expect(ok("", "red").success).toBe(false);
  });
});

describe("RoomInput", () => {
  it("trims, and refuses an empty name", () => {
    expect(RoomInput.parse({ name: "  Studio A ", description: " " })).toEqual({ name: "Studio A", description: null });
    expect(RoomInput.safeParse({ name: "   ", description: "" }).success).toBe(false);
    expect(RoomInput.safeParse({ name: "Studio A", description: "a".repeat(241) }).success).toBe(false);
  });
});

describe("rooms", () => {
  it.each(["room_has_bookings", "last_room"])("explains %s", async (message) => {
    use(() => ({ error: { message } }));
    expect(await toggleRoom("studio-x", idle, form({ id: ROOM, active: "false" }))).toEqual({ status: "error", message });
    expect(revalidateStudioHosts).not.toHaveBeenCalled();
  });
  it("stays inside the studio", async () => {
    await toggleRoom("studio-x", idle, form({ id: ROOM, active: "false" }));
    await saveRoom("studio-x", idle, form({ id: ROOM, name: "Studio B", description: "" }));
    for (const c of db.calls) expect(c.ops.filter(([n]) => n === "eq").map(([, a]) => a)).toEqual([["id", ROOM], ["studio_id", STUDIO]]);
    expect(revalidateStudioHosts).toHaveBeenCalledTimes(1);
  });
  it("hiding a room takes it off the booking page at once, not after one more visit", async () => {
    await toggleRoom("studio-x", idle, form({ id: ROOM, active: "false" }));
    expect(expireStudioHosts).toHaveBeenCalledWith(STUDIO, "studio-x");
  });
  it("is for owners", async () => {
    role = "staff";
    expect(await saveRoom("studio-x", idle, form({ name: "Studio B" }))).toEqual({ status: "error", message: "ownerOnly" });
    expect(await toggleRoom("studio-x", idle, form({ id: ROOM, active: "true" }))).toEqual({ status: "error", message: "ownerOnly" });
    expect(db.calls).toEqual([]);
  });
});

describe("saveBranding", () => {
  const logo = `${STUDIO}/logo-new.webp`, old = `${STUDIO}/logo-old.webp`;
  const withOld = (c: Call): Reply => (first(c) === "select" ? { data: { logo_path: old } } : {});
  it("saves, then drops the old file", async () => {
    use(withOld);
    expect(await saveBranding("studio-x", idle, form({ logoPath: logo, color: "#112233" }))).toMatchObject({ status: "saved" });
    expect(arg(db.calls[1], "update")).toEqual([{ logo_path: logo, primary_color: "#112233", brand_color_2: null, brand_angle: 135 }]);
    expect(removed).toEqual([[old]]);
    expect(completeStep).not.toHaveBeenCalled();
  });
  it("saves a gradient, and refuses a direction we don't offer", async () => {
    use(withOld);
    await saveBranding("studio-x", idle, form({ logoPath: logo, color: "#112233", color2: "#AABBCC", angle: "90" }));
    expect(arg(db.calls[1], "update")).toEqual([{ logo_path: logo, primary_color: "#112233", brand_color_2: "#aabbcc", brand_angle: 90 }]);
    expect(await saveBranding("studio-x", idle, form({ logoPath: logo, color: "#112233", color2: "#AABBCC", angle: "12" }))).toEqual({ status: "error", message: "invalid" });
    expect(await saveBranding("studio-x", idle, form({ logoPath: logo, color: "#112233", color2: "red", angle: "90" }))).toEqual({ status: "error", message: "invalid" });
  });
  it("keeps the old file when saving fails, or when the logo didn't change", async () => {
    use((c) => (first(c) === "update" ? { error: { message: "x" } } : withOld(c)));
    expect(await saveBranding("studio-x", idle, form({ logoPath: logo, color: "#112233" }))).toEqual({ status: "error", message: "failed" });
    use(withOld);
    await saveBranding("studio-x", idle, form({ logoPath: old, color: "#112233" }));
    expect(removed).toEqual([]);
  });
  it("ends the step when sent from the setup", async () => {
    use(withOld);
    await saveBranding("studio-x", idle, form({ logoPath: "", color: "#112233", wizard: "1" }));
    expect(completeStep).toHaveBeenCalledWith("studio-x", "image");
  });
});
