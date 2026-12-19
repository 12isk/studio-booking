"use server";
import { z } from "zod";
import { startSignup } from "@/lib/invitations";

const Input = z.object({ code: z.string().trim().min(1).max(40), email: z.string().trim().pipe(z.email().max(200)) });

export type SignupState = { sentTo?: string; error?: "invalid" | "invalid_code" | "too_many" | "failed"; code?: string; email?: string };

export async function requestLink(_: SignupState, form: FormData): Promise<SignupState> {
  const typed = { code: String(form.get("code") ?? ""), email: String(form.get("email") ?? "") };
  const input = Input.safeParse(typed);
  if (!input.success) return { error: "invalid", ...typed };
  const result = await startSignup(input.data.code, input.data.email);
  return result === "sent" ? { sentTo: input.data.email } : { error: result, ...typed };
}
