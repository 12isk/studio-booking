import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, first, type Call, type Reply } from "./fake-db";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => { throw new Error("use the fake db"); } }));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test" }));
vi.mock("@/lib/email/deliver", () => ({ deliver: vi.fn() }));
const { deliver } = await import("@/lib/email/deliver");
const { runSetupReminders, setupReminderDue } = await import("@/lib/onboarding-reminders");
type Admin = NonNullable<Parameters<typeof runSetupReminders>[1]>;
const send = vi.mocked(deliver);

const NOW = new Date("2026-12-20T12:00:00Z");
const ago = (h: number) => new Date(NOW.getTime() - h * 3600_000);

describe("setupReminderDue", () => {
  it.each([
    [23 + 59 / 60, 0, false], [24, 0, true], [24, 1, false], [71.9, 1, false], [72, 1, true], [72, 2, false], [200, 2, false],
    [14 * 24, 0, true], [14 * 24 + 1, 0, false], [14 * 24 + 1, 1, false],
  ])("%d h after the last step, %d sent: %s", (hours, sent, due) => {
    expect(setupReminderDue({ stepAt: ago(hours), sent }, NOW)).toBe(due);
  });
  it("never writes to a studio from before the setup existed", () => {
    expect(setupReminderDue({ stepAt: null, sent: 0 }, NOW)).toBe(false);
  });
});

describe("runSetupReminders", () => {
  const studio = (over: object = {}) => ({
    id: "s1", slug: "elan", name: "Élan", onboarding_step: "tarifs", onboarding_step_at: ago(25).toISOString(), onboarding_reminders: 0, ...over,
  });
  let rows: object[], claimed: object[], owners: object[];
  let db: ReturnType<typeof fakeDb>;
  const getUserById = vi.fn(async (id: string) => ({ data: { user: { email: `${id}@example.invalid` } }, error: null }));
  const respond = (c: Call): Reply => {
    if (c.table === "studio_members") return { data: owners };
    return first(c) === "update" ? { data: claimed } : { data: rows };
  };
  const run = () => runSetupReminders(NOW, { ...db.client, auth: { admin: { getUserById } } } as unknown as Admin);
  const updates = () => db.calls.filter((c) => first(c) === "update");
  const eqs = (c: Call) => Object.fromEntries(c.ops.filter(([op]) => op === "eq").map(([, a]) => a as [string, unknown]));

  beforeEach(() => {
    rows = [studio()]; claimed = [{ id: "s1" }]; owners = [{ user_id: "ada" }, { user_id: "bob" }];
    db = fakeDb(respond);
    send.mockReset().mockResolvedValue("sent");
    vi.stubEnv("PLATFORM_EMAIL_ALERT", "help@example.invalid");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it("reads only drafts the owner sets up alone", async () => {
    await run();
    expect(eqs(db.calls[0])).toEqual({ status: "draft", done_for_you: false });
    expect(eqs(db.calls.find((c) => c.table === "studio_members")!)).toEqual({ studio_id: "s1", role: "owner" });
  });
  it("writes to every owner, with a button to the step they stopped at", async () => {
    expect(await run()).toBe(1);
    expect(send.mock.calls.map(([m]) => m.to)).toEqual(["ada@example.invalid", "bob@example.invalid"]);
    const mail = send.mock.calls[0][0];
    expect(mail.content.subject).toBe("Votre page de réservation n'est pas encore en ligne");
    expect(mail.content.text).toContain("https://app.test/onboarding/elan/tarifs");
    expect(mail.content.text).toContain("Vos tarifs");
    expect(mail.content.text).not.toContain("coup de main");
    expect(mail.replyTo ?? null).toBeNull();
  });
  it("claims the reminder before sending, on the old count", async () => {
    send.mockImplementation(async () => { expect(updates()).toHaveLength(1); return "sent"; });
    await run();
    expect(arg(updates()[0], "update")).toEqual([{ onboarding_reminders: 1 }]);
    expect(eqs(updates()[0])).toEqual({ id: "s1", status: "draft", onboarding_reminders: 0 });
  });
  it("sends nothing when another tick claimed it", async () => {
    claimed = [];
    expect(await run()).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });
  it("offers help in the second one, with an address to reply to", async () => {
    rows = [studio({ onboarding_reminders: 1, onboarding_step_at: ago(73).toISOString() })];
    await run();
    expect(send.mock.calls[0][0].content.text).toContain("Besoin d'un coup de main ? Répondez à cet e-mail");
    expect(send.mock.calls[0][0].replyTo).toBe("help@example.invalid");
  });
  it("doesn't ask for a reply nobody would read", async () => {
    vi.stubEnv("PLATFORM_EMAIL_ALERT", "");
    rows = [studio({ onboarding_reminders: 1, onboarding_step_at: ago(73).toISOString() })];
    await run();
    expect(send.mock.calls[0][0].content.text).not.toContain("Répondez");
  });
  it("first seen after 72 h, sends one email, not two in a row", async () => {
    rows = [studio({ onboarding_step_at: ago(80).toISOString() })];
    await run();
    expect(arg(updates()[0], "update")).toEqual([{ onboarding_reminders: 2 }]);
    expect(send.mock.calls[0][0].content.text).toContain("coup de main");
  });
  it("gives the reminder back when every send failed, not when one got through", async () => {
    send.mockResolvedValue("failed");
    expect(await run()).toBe(0);
    expect(arg(updates()[1], "update")).toEqual([{ onboarding_reminders: 0 }]);
    db = fakeDb(respond);
    send.mockResolvedValueOnce("failed").mockResolvedValue("sent");
    expect(await run()).toBe(1);
    expect(updates()).toHaveLength(1);
  });
});
