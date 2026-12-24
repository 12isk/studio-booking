import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeDb } from "./fake-db";

let db: ReturnType<typeof fakeDb>;
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => db.client }));
vi.mock("@/lib/env", () => ({ appUrl: () => "https://app.test" }));
vi.mock("@/lib/payments/stripe-jobs", () => ({ runCheckouts: vi.fn(), runRefunds: vi.fn() }));
vi.mock("@/lib/payments/stripe-account", () => ({ runAccountChecks: vi.fn(async () => 3) }));
const { runCheckouts, runRefunds } = await import("@/lib/payments/stripe-jobs");
const { GET } = await import("@/app/api/cron/tick/route");

const tick = (query = "", secret = "s3cret") =>
  GET(new Request(`http://localhost/api/cron/tick${query}`, { headers: { authorization: `Bearer ${secret}` } }));

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "s3cret");
  db = fakeDb(() => ({ data: [] }));
  vi.mocked(runCheckouts).mockReset().mockResolvedValue(2);
  vi.mocked(runRefunds).mockReset().mockResolvedValue(1);
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it("runs the Stripe jobs with the others", async () => {
  expect(await (await tick()).json()).toMatchObject({ reminders24: 0, digests: 0, setups: 0, alerts: 0, accounts: 3, checkouts: 2, refunds: 1, billed: 0, closed: 0 });
  expect(db.calls.some((c) => c.table === "subscriptions")).toBe(true);
  expect(db.calls.length).toBeGreaterThan(0);
});
it("?only=stripe sends no reminder or digest", async () => {
  expect(await (await tick("?only=stripe")).json()).toMatchObject({ checkouts: 2, refunds: 1 });
  expect(db.calls).toHaveLength(0);
});
it("a failing Stripe job doesn't stop the others", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(runCheckouts).mockRejectedValue(new Error("stripe down"));
  expect(await (await tick()).json()).toMatchObject({ checkouts: 0, refunds: 1 });
});
it("still needs the secret", async () => {
  expect((await tick("?only=stripe", "wrong")).status).toBe(401);
  expect(runRefunds).not.toHaveBeenCalled();
});
