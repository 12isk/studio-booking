import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DAILY_CAP, sendContactRequest, whatsappLink } from "@/lib/contact";
import { postEmail } from "@/lib/email/deliver";
import type { AdminClient } from "@/lib/booking-email";

vi.mock("@/lib/email/deliver", () => ({ postEmail: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

describe("whatsappLink", () => {
  it.each(["+225 07 00 00 00 00", "00225 0700000000", "2250700000000"])("normalises %s", (n) =>
    expect(whatsappLink(n, "Ça va ? A & B")).toBe(`https://wa.me/2250700000000?text=${encodeURIComponent("Ça va ? A & B")}`));
  it.each([undefined, "", "  ", "12"])("is hidden for %s", (n) => expect(whatsappLink(n, "x")).toBeNull());
});

describe("sendContactRequest", () => {
  const typed = { studio: "Studio  Lagune\r\n", city: "Abidjan", email: " awa@example.test ", phone: "", message: "Bonjour <b>", website: "" };
  const insert = vi.fn();
  const db = (count: number | null, error: unknown = null) => ({
    from: () => ({ select: () => ({ gte: async () => ({ count, error }) }), insert }),
  }) as unknown as AdminClient;

  beforeEach(() => {
    vi.stubEnv("PLATFORM_EMAIL_ALERT", "platform@example.invalid");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.test");
    insert.mockReset().mockResolvedValue({ error: null });
    vi.mocked(postEmail).mockReset().mockResolvedValue({ result: "sent", id: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it("emails the platform; a reply goes to the visitor", async () => {
    expect(await sendContactRequest(typed, db(0))).toBe("sent");
    const mail = vi.mocked(postEmail).mock.calls[0][0];
    expect(mail).toMatchObject({ to: "platform@example.invalid", replyTo: "awa@example.test" });
    expect(mail.content.subject).toContain("Studio Lagune");
    expect(mail.content.subject).not.toMatch(/[\r\n]/);
    expect(mail.content.html).toContain("Bonjour &lt;b&gt;");
    expect(mail.content.text).toContain("Abidjan");
    expect(mail.content.text).not.toContain("Téléphone"); // left empty
  });
  it("stores no personal data, only that a request came in", async () => {
    await sendContactRequest(typed, db(0));
    expect(insert).toHaveBeenCalledWith({});
  });
  it("sends the same request twice under one key, so a double tap arrives once", async () => {
    await sendContactRequest(typed, db(0));
    await sendContactRequest(typed, db(1));
    const [a, b] = vi.mocked(postEmail).mock.calls.map(([m]) => m.idempotencyKey);
    expect(a).toBe(b);
  });
  it.each([{ studio: " " }, { city: "" }, { email: "nope" }, { message: "x".repeat(2001) }])("refuses %o", async (bad) => {
    expect(await sendContactRequest({ ...typed, ...bad }, db(0))).toBe("invalid");
    expect(postEmail).not.toHaveBeenCalled();
  });
  it("tells a bot all went well and sends nothing", async () => {
    expect(await sendContactRequest({ ...typed, website: "http://spam.test" }, db(0))).toBe("sent");
    expect(postEmail).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });
  it("stops at the daily cap, so the form can't use up the emails bookings need", async () => {
    expect(await sendContactRequest(typed, db(DAILY_CAP))).toBe("too_many");
    expect(postEmail).not.toHaveBeenCalled();
  });
  it("fails closed when it can't count, and says so when the email or the address is missing", async () => {
    expect(await sendContactRequest(typed, db(null, { message: "down" }))).toBe("failed");
    expect(postEmail).not.toHaveBeenCalled();
    vi.mocked(postEmail).mockResolvedValue({ result: "failed" });
    expect(await sendContactRequest(typed, db(0))).toBe("failed");
    vi.stubEnv("PLATFORM_EMAIL_ALERT", "");
    expect(await sendContactRequest(typed, db(0))).toBe("failed");
  });
});
