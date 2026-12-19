import { beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, first, type Call, type Reply } from "./fake-db";

let db: ReturnType<typeof fakeDb>;
let ctx: { role: string; studio: { id: string; slug: string; status: string; country: string; onboarding_step: string } };
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); },
  notFound: () => { throw new Error("NOT_FOUND"); },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSessionClient: async () => ({ ...db.client, auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) } }) }));
vi.mock("@/lib/dashboard", () => ({ getStudioContext: async () => ctx }));
vi.mock("@/lib/setup", () => ({ loadSetup: vi.fn() }));
const { loadSetup } = await import("@/lib/setup");
const { completeStep, createStudio, updateStudio } = await import("@/app/onboarding/actions");
const { listMyStudios } = await import("@/lib/my-studios");

const none = { rooms: 0, offerings: 0, hours: 0, payments: false };
const updated = () => db.calls.filter((c) => first(c) === "update").map((c) => arg(c, "update")![0] as Record<string, unknown>);
const use = (respond: (c: Call) => Reply = () => ({})) => { db = fakeDb(respond); };

beforeEach(() => {
  ctx = { role: "owner", studio: { id: "s1", slug: "studio-x", status: "draft", country: "CI", onboarding_step: "salles" } };
  vi.mocked(loadSetup).mockReset().mockResolvedValue({ rooms: 1, offerings: 1, hours: 7, payments: false });
  vi.spyOn(console, "error").mockImplementation(() => {});
  use();
});

describe("completeStep", () => {
  it("saves the progress and moves on", async () => {
    await expect(completeStep("studio-x", "salles")).rejects.toThrow("REDIRECT /onboarding/studio-x/tarifs");
    expect(updated()).toEqual([{ onboarding_step: "tarifs", onboarding_step_at: expect.any(String) }]);
  });
  it("keeps the furthest step when an earlier one is fixed", async () => {
    ctx.studio.onboarding_step = "regles";
    await expect(completeStep("studio-x", "image")).rejects.toThrow("REDIRECT /onboarding/studio-x/salles");
    expect(updated()[0].onboarding_step).toBe("regles");
  });
  it.each(["salles", "tarifs", "horaires"] as const)("refuses %s while it is empty", async (step) => {
    ctx.studio.onboarding_step = step;
    vi.mocked(loadSetup).mockResolvedValue(none);
    await expect(completeStep("studio-x", step)).rejects.toThrow(`REDIRECT /onboarding/studio-x/${step}?manque=1`);
    expect(updated()).toEqual([]);
  });
  it("lets payments wait", async () => {
    ctx.studio.onboarding_step = "paiements";
    vi.mocked(loadSetup).mockResolvedValue(none);
    await expect(completeStep("studio-x", "paiements")).rejects.toThrow("REDIRECT /onboarding/studio-x/lancer");
  });
  it("can't jump over steps", async () => {
    await expect(completeStep("studio-x", "regles")).rejects.toThrow("REDIRECT /onboarding/studio-x/salles");
    expect(updated()).toEqual([]);
  });
  it("is closed to staff, and to studios already online", async () => {
    ctx.role = "staff";
    await expect(completeStep("studio-x", "salles")).rejects.toThrow("NOT_FOUND");
    ctx = { role: "owner", studio: { ...ctx.studio, status: "live" } };
    await expect(completeStep("studio-x", "salles")).rejects.toThrow("REDIRECT /d/studio-x");
    expect(updated()).toEqual([]);
  });
});

const form = (over: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ name: "Studio X", slug: "studio-x", country: "CI", contactEmail: "x@example.invalid", contactPhone: "", address: "", ...over })) f.set(k, v);
  return f;
};

describe("createStudio", () => {
  it("creates it and opens the second step", async () => {
    use(() => ({ data: "studio-x" }));
    await expect(createStudio({}, form())).rejects.toThrow("REDIRECT /onboarding/studio-x/image");
  });
  it.each(["slug_taken", "slug_reserved"])("shows %s under the address", async (message) => {
    use(() => ({ error: { message } }));
    expect(await createStudio({}, form())).toEqual({ errors: { slug: message } });
  });
  it("sends a second click to the studio the first one made", async () => {
    use(() => ({ error: { message: "no_code" } }));
    await expect(createStudio({}, form())).rejects.toThrow("REDIRECT /onboarding");
  });
  it("asks nothing of the database when a field is wrong", async () => {
    expect(await createStudio({}, form({ contactEmail: "x", slug: "admin" }))).toEqual({ errors: { slug: "slug_reserved", contactEmail: "invalid" } });
    expect(db.calls).toEqual([]);
  });
});

describe("updateStudio", () => {
  it("never sends the country, and goes on under the new address", async () => {
    use((c) => (first(c) === "update" ? { data: { slug: "studio-y" } } : {}));
    await expect(updateStudio("studio-x", {}, form({ slug: "studio-y", country: "FR" }))).rejects.toThrow("REDIRECT /onboarding/studio-y/image");
    expect(updated()[0]).not.toHaveProperty("country");
    expect(updated()[0]).toMatchObject({ slug: "studio-y", contact_email: "x@example.invalid" });
  });
  it("explains a taken address", async () => {
    use((c) => (first(c) === "update" ? { error: { code: "23505", message: "duplicate key" } } : {}));
    expect(await updateStudio("studio-x", {}, form({ slug: "taken" }))).toEqual({ errors: { slug: "slug_taken" } });
  });
});

describe("listMyStudios", () => {
  it("asks for the user's memberships, since anyone can read live studios", async () => {
    use(() => ({ data: [
      { role: "staff", studios: { id: "2", slug: "b", name: "Beta", status: "live", onboarding_step: "lancer" } },
      { role: "owner", studios: { id: "1", slug: "a", name: "Alpha", status: "draft", onboarding_step: "salles" } },
    ] }));
    const list = await listMyStudios(db.client as never, "u1");
    expect(db.calls[0].table).toBe("studio_members");
    expect(arg(db.calls[0], "eq")).toEqual(["user_id", "u1"]);
    expect(list.map((s) => [s.name, s.role])).toEqual([["Alpha", "owner"], ["Beta", "staff"]]);
  });
});
