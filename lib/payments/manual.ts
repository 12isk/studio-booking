import { z } from "zod";
import type { PaymentProvider } from "@/lib/payments/types";

/** Ways a guest can pay the studio directly. Keep in sync with confirm_manual_deposit(). */
export const MANUAL_METHODS = ["wave", "orange_money", "mtn_momo", "moov_money", "bank_transfer", "cash"] as const;
export type ManualMethod = (typeof MANUAL_METHODS)[number];

export const ManualInstruction = z.object({
  method: z.enum(MANUAL_METHODS),
  number: z.string().trim().min(3).max(40),
  holder: z.string().trim().max(80).optional(),
});
export type ManualInstruction = z.infer<typeof ManualInstruction>;
export const ManualInstructions = z.array(ManualInstruction).min(1).max(5);

/** The guest pays the studio straight away (Wave, Orange Money, ...) and staff confirm it in the dashboard. */
export const manualProvider: PaymentProvider = {
  id: "manual",
  async createDeposit(account, req) {
    const instructions = ManualInstructions.parse(account.manual_instructions);
    return { kind: "instructions", instructions, providerRef: req.reference };
  },
  async refund() {
    return { status: "manual_required" };
  },
};

/** Hold lengths an owner can pick for manual deposits (minutes): 2 h, 6 h, 12 h, 24 h, 48 h. */
export const HOLD_CHOICES = [120, 360, 720, 1440, 2880] as const;

/** Payment settings form -> validated instructions. Rows with no number are ignored (blank rows in the editor). */
export function manualSettingsFromForm(form: FormData):
  | { ok: true; instructions: ManualInstruction[]; holdMinutes: number }
  | { ok: false } {
  const methods = form.getAll("method").map(String);
  const numbers = form.getAll("number").map(String);
  const holders = form.getAll("holder").map(String);
  const rows = methods
    .map((method, i) => ({ method, number: (numbers[i] ?? "").trim(), holder: (holders[i] ?? "").trim() || undefined }))
    .filter((r) => r.number !== "");
  const instructions = ManualInstructions.safeParse(rows);
  const holdMinutes = Number(form.get("holdMinutes"));
  if (!instructions.success || !(HOLD_CHOICES as readonly number[]).includes(holdMinutes)) return { ok: false };
  return { ok: true, instructions: instructions.data, holdMinutes };
}
