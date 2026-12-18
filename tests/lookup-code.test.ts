import { describe, expect, it } from "vitest";
import { codeHash, codeRequestAllowed, CodeInput, newCode, newSessionToken, sha256Hex } from "@/lib/lookup-code";
import { toE164 } from "@/lib/booking";

describe("lookup codes", () => {
  it("draws 6-digit codes, leading zeros kept", () => {
    for (let i = 0; i < 200; i++) expect(newCode()).toMatch(/^\d{6}$/);
  });

  it("draws 43-character session tokens that differ", () => {
    const a = newSessionToken();
    expect(a).toHaveLength(43);
    expect(newSessionToken()).not.toBe(a);
  });

  it("hashes a code together with its row id, like the SQL test", () => {
    expect(codeHash("id", "123456")).toBe(sha256Hex("id:123456"));
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("allows 3 codes per hour", () => {
    expect(codeRequestAllowed(2)).toBe(true);
    expect(codeRequestAllowed(3)).toBe(false);
  });

  it("accepts exactly 6 digits", () => {
    expect(CodeInput.safeParse(" 012345 ").success).toBe(true);
    expect(CodeInput.safeParse("12345").success).toBe(false);
    expect(CodeInput.safeParse("12a456").success).toBe(false);
  });

  it("finds the same guest whatever way the phone is typed", () => {
    expect(toE164("07 07 07 07 07", "CI")).toBe(toE164("+225 0707070707", "CI"));
  });
});
