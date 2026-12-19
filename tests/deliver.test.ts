import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDb, first } from "./fake-db";

let db: ReturnType<typeof fakeDb>;
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => db.client }));
const { deliver } = await import("@/lib/email/deliver");
const { sendBookingEmail } = await import("@/lib/email/send");

const content = { subject: "S", html: "<p>H</p>", text: "T" };
const mail = { fromName: 'Studio "X" <y>', to: "a@example.invalid", replyTo: "r@example.invalid", content, idempotencyKey: "k1" };
const booking = { studioId: "s1", bookingId: "b1", kind: "booking_confirmed" as const, to: "a@example.invalid", fromName: "Studio", content };
const post = vi.fn();

beforeEach(() => {
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("EMAIL_FROM", "reservations@example.invalid");
  vi.stubGlobal("fetch", post.mockReset().mockResolvedValue(new Response(JSON.stringify({ id: "em_1" }))));
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  db = fakeDb((c) => (first(c) === "insert" ? { data: { id: "log1" } } : {}));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("deliver", () => {
  it("posts one email to Resend with a safe sender name", async () => {
    expect(await deliver(mail)).toBe("sent");
    const [, init] = post.mock.calls[0];
    expect(init.headers["Idempotency-Key"]).toBe("k1");
    expect(JSON.parse(init.body)).toEqual({
      from: "Studio X y <reservations@example.invalid>", to: ["a@example.invalid"], reply_to: "r@example.invalid",
      subject: "S", html: "<p>H</p>", text: "T",
    });
  });
  it("never throws: skipped without a key, failed on a refusal or a network error", async () => {
    post.mockResolvedValueOnce(new Response("no", { status: 422 }));
    expect(await deliver(mail)).toBe("failed");
    post.mockRejectedValueOnce(new Error("offline"));
    expect(await deliver(mail)).toBe("failed");
    vi.stubEnv("RESEND_API_KEY", "");
    expect(await deliver(mail)).toBe("skipped");
  });
});

describe("sendBookingEmail", () => {
  it("logs the email and keeps Resend's id", async () => {
    expect(await sendBookingEmail(booking)).toBe("sent");
    expect(db.calls.map(first)).toEqual(["insert", "update"]);
    expect(db.calls[1].ops[0][1]).toEqual([{ resend_id: "em_1" }]);
    expect(post.mock.calls[0][1].headers["Idempotency-Key"]).toBe("b1:booking_confirmed");
  });
  it("frees the log row when the send fails", async () => {
    post.mockRejectedValueOnce(new Error("offline"));
    expect(await sendBookingEmail(booking)).toBe("failed");
    expect(db.calls.map(first)).toEqual(["insert", "delete"]);
  });
  it("writes no log row without a key", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect(await sendBookingEmail(booking)).toBe("skipped");
    expect(db.calls).toEqual([]);
  });
});
