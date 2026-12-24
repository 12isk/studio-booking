"use server";
import { sendContactRequest, type ContactFields, type ContactResult } from "@/lib/contact";

export type ContactState = { result?: ContactResult; typed?: ContactFields };

export async function contact(_: ContactState, form: FormData): Promise<ContactState> {
  const get = (name: string) => { const v = form.get(name); return typeof v === "string" ? v : ""; };
  const typed = { studio: get("studio"), city: get("city"), email: get("email"), phone: get("phone"), message: get("message") };
  const result = await sendContactRequest({ ...typed, website: get("website") });
  return result === "sent" ? { result } : { result, typed };
}
