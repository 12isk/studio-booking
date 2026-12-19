import { beforeEach, describe, expect, it, vi } from "vitest";
import { arg, fakeDb, first, type Call, type Reply } from "./fake-db";
import { DEFAULT_RULE, RulesInput, fieldsFromRule, ruleFromFields } from "@/lib/booking-rules";
import { hoursFromForm, hoursToForm } from "@/lib/opening-hours";

let db: ReturnType<typeof fakeDb>;
let role = "owner";
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/studio-cache", () => ({ revalidateStudioHosts: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSessionClient: async () => db.client }));
vi.mock("@/lib/dashboard", () => ({ getStudioContext: async () => ({ role, studio: { id: "s1", slug: "studio-x" } }) }));
vi.mock("@/app/onboarding/actions", () => ({ completeStep: vi.fn() }));
const { completeStep } = await import("@/app/onboarding/actions");
const { revalidateStudioHosts } = await import("@/lib/studio-cache");
const { saveHours } = await import("@/app/d/[slug]/horaires/actions");
const { saveRules } = await import("@/app/d/[slug]/regles/actions");

const idle = { status: "idle" } as const;
const use = (respond: (c: Call) => Reply = () => ({})) => { db = fakeDb(respond); };
beforeEach(() => { use(); role = "owner"; vi.clearAllMocks(); vi.spyOn(console, "error").mockImplementation(() => {}); });

const hoursForm = (days: Record<number, [string, string]>, more: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [d, [start, end]] of Object.entries(days)) { f.set(`open-${d}`, "on"); f.set(`start-${d}`, start); f.set(`end-${d}`, end); }
  for (const [k, v] of Object.entries(more)) f.set(k, v);
  return f;
};
const rows = (f: FormData) => { const r = hoursFromForm(f); return r.ok ? r.rows : r.error; };
const back = (days: ReturnType<typeof hoursToForm>["days"]) => hoursForm(Object.fromEntries(days.filter((d) => d.open).map((d) => [d.weekday, [d.start, d.end]])));

describe("opening hours", () => {
  it.each([
    ["10:00", "22:00", 600, 1320], ["20:00", "02:00", 1200, 1560], ["00:00", "00:00", 0, 1440], ["09:30", "00:00", 570, 1440],
  ])("%s to %s", (start, end, start_minute, end_minute) => {
    const saved = [{ weekday: 3, start_minute, end_minute }];
    expect(rows(hoursForm({ 3: [start, end] }))).toEqual(saved);
    const shown = hoursToForm(saved);
    expect(shown.lossy).toBe(false);
    expect(shown.days[2]).toEqual({ weekday: 3, open: true, start, end });
    expect(rows(back(shown.days))).toEqual(saved);
  });
  it("needs one open day, and real times", () => {
    expect(rows(hoursForm({}))).toBe("empty");
    expect(rows(hoursForm({ 1: ["", "22:00"] }))).toBe("invalid");
    expect(rows(hoursForm({ 1: ["25:00", "22:00"] }))).toBe("invalid");
  });
  it("starts with 10:00 to 22:00 every day", () => {
    const { days, lossy } = hoursToForm([]);
    expect(lossy).toBe(false);
    expect(days).toHaveLength(7);
    expect(days.every((d) => d.open && d.start === "10:00" && d.end === "22:00")).toBe(true);
  });
  it("says when a saved day can't be shown as one window", () => {
    expect(hoursToForm([{ weekday: 1, start_minute: 540, end_minute: 720 }, { weekday: 1, start_minute: 840, end_minute: 1200 }]).lossy).toBe(true);
    expect(hoursToForm([{ weekday: 1, start_minute: 0, end_minute: 2000 }]).lossy).toBe(true);
  });
});

describe("refund rule", () => {
  const std = { fullHours: 48, partialPercent: 50, partialHours: 24 };
  it("is the database's default by default", () => {
    expect(DEFAULT_RULE).toEqual(std);
    expect(ruleFromFields(std)).toEqual({ tiers: [{ hours_before: 48, percent: 100 }, { hours_before: 24, percent: 50 }, { hours_before: 0, percent: 0 }] });
  });
  it.each([std, { fullHours: 72, partialPercent: 0, partialHours: 0 }, { fullHours: 24, partialPercent: 30, partialHours: 0 }, { fullHours: 0, partialPercent: 0, partialHours: 0 }])(
    "%o survives a round trip", (f) => expect(fieldsFromRule(ruleFromFields(f))).toEqual(f));
  it("has two tiers without a partial refund, one when always refunded", () => {
    expect(ruleFromFields({ fullHours: 48, partialPercent: 0, partialHours: 0 }).tiers).toEqual([{ hours_before: 48, percent: 100 }, { hours_before: 0, percent: 0 }]);
    expect(ruleFromFields({ fullHours: 0, partialPercent: 0, partialHours: 0 }).tiers).toEqual([{ hours_before: 0, percent: 100 }]);
  });
  it("gives up on a rule the form can't show", () => {
    const tiers = (...t: [number, number][]) => fieldsFromRule({ tiers: t.map(([hours_before, percent]) => ({ hours_before, percent })) });
    expect(tiers([72, 100], [48, 75], [24, 50], [0, 0])).toBeNull();
    expect(tiers([48, 80], [0, 0])).toBeNull();
    expect(tiers([0, 0])).toBeNull();
    expect(tiers([1.5, 100], [0, 0])).toBeNull();
    expect(fieldsFromRule("nope")).toBeNull();
  });
});

const rules = { bookingMode: "request", depositPercent: "30", requestExpiryHours: "24", fullHours: "48", partialPercent: "50", partialHours: "24" };
describe("RulesInput", () => {
  const ok = (over: object) => RulesInput.safeParse({ ...rules, ...over }).success;
  it("reads the form", () => expect(RulesInput.parse(rules)).toEqual({ bookingMode: "request", depositPercent: 30, requestExpiryHours: 24, fullHours: 48, partialPercent: 50, partialHours: 24 }));
  it("keeps to the limits", () => {
    for (const bad of [{ depositPercent: "9" }, { depositPercent: "101" }, { depositPercent: "" }, { requestExpiryHours: "0" }, { requestExpiryHours: "169" },
      { fullHours: "721" }, { partialPercent: "101" }, { partialHours: "48" }, { bookingMode: "auto" }]) expect(ok(bad), JSON.stringify(bad)).toBe(false);
  });
  it("ignores the partial hours without a partial refund", () => {
    expect(RulesInput.parse({ ...rules, partialPercent: "0", partialHours: "300" })).toMatchObject({ partialPercent: 0, partialHours: 0 });
  });
});

describe("saving", () => {
  const form = (o: Record<string, string>) => hoursForm({}, o);
  const limits = { bufferMinutes: "15", leadTimeMinutes: "120", horizonDays: "60" };
  it("replaces the hours and saves the booking limits", async () => {
    expect(await saveHours("studio-x", idle, hoursForm({ 5: ["20:00", "02:00"] }, limits))).toMatchObject({ status: "saved" });
    expect(arg(db.calls.find((c) => c.table === "rpc:set_opening_hours")!, "args")).toEqual([{ p_studio: "s1", p_hours: [{ weekday: 5, start_minute: 1200, end_minute: 1560 }] }]);
    expect(arg(db.calls.find((c) => first(c) === "update")!, "update")).toEqual([{ buffer_minutes: 15, lead_time_minutes: 120, horizon_days: 60 }]);
    expect(revalidateStudioHosts).toHaveBeenCalled();
    expect(completeStep).not.toHaveBeenCalled();
  });
  it("writes nothing when something is wrong", async () => {
    expect(await saveHours("studio-x", idle, form(limits))).toEqual({ status: "error", message: "empty" });
    expect(await saveHours("studio-x", idle, hoursForm({ 1: ["10:00", "22:00"] }, { ...limits, horizonDays: "0" }))).toEqual({ status: "error", message: "invalid" });
    expect(await saveRules("studio-x", idle, form({ ...rules, partialHours: "90" }))).toEqual({ status: "error", message: "invalid" });
    role = "staff";
    expect(await saveRules("studio-x", idle, form(rules))).toEqual({ status: "error", message: "ownerOnly" });
    expect(await saveHours("studio-x", idle, hoursForm({ 1: ["10:00", "22:00"] }, limits))).toEqual({ status: "error", message: "ownerOnly" });
    expect(db.calls).toEqual([]);
  });
  it("saves the rules, and ends the step in the setup", async () => {
    await saveRules("studio-x", idle, form({ ...rules, wizard: "1" }));
    expect(arg(db.calls[0], "update")).toEqual([{ booking_mode: "request", deposit_percent: 30, request_expiry_hours: 24, refund_rule: ruleFromFields({ fullHours: 48, partialPercent: 50, partialHours: 24 }) }]);
    expect(completeStep).toHaveBeenCalledWith("studio-x", "regles");
    await saveHours("studio-x", idle, hoursForm({ 1: ["10:00", "22:00"] }, { ...limits, wizard: "1" }));
    expect(completeStep).toHaveBeenCalledWith("studio-x", "horaires");
  });
});
