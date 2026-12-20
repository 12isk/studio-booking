import { describe, expect, it } from "vitest";
import { contactLinks } from "@/lib/contact";

const t = { subject: "Un code", message: "Bonjour, ça va ? A & B" };

describe("contactLinks", () => {
  it.each(["+225 07 00 00 00 00", "00225 0700000000", "2250700000000"])("normalises %s", (whatsapp) =>
    expect(contactLinks({ whatsapp }, t).whatsapp).toBe(`https://wa.me/2250700000000?text=${encodeURIComponent(t.message)}`));
  it.each([undefined, "", "  ", "12"])("hides WhatsApp for %s", (whatsapp) => expect(contactLinks({ whatsapp }, t).whatsapp).toBeNull());
  it("builds the email", () => expect(contactLinks({ email: " a@b.co " }, t).email).toEqual({
    address: "a@b.co", href: `mailto:a@b.co?subject=${encodeURIComponent(t.subject)}&body=${encodeURIComponent(t.message)}` }));
  it("hides a bad email", () => expect(contactLinks({ email: "nope" }, t).email).toBeNull());
  it("falls back: WhatsApp, then email, then the code page", () => {
    expect(contactLinks({ whatsapp: "+33612345678", email: "a@b.co" }, t).fallback).toContain("wa.me/33612345678");
    expect(contactLinks({ email: "a@b.co" }, t).fallback).toContain("mailto:");
    expect(contactLinks({}, t).fallback).toBe("/inscription");
  });
});
