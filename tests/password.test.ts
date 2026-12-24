import { describe, expect, it } from "vitest";
import { checkNewPassword, mustConfirmCode, passwordErrorKey } from "@/lib/password";

describe("checkNewPassword", () => {
  it("takes a long enough password typed twice, spaces included", () => {
    expect(checkNewPassword(" studio 2026 ", " studio 2026 ")).toEqual({ ok: true, password: " studio 2026 " });
  });
  it("refuses short, too long and mismatched passwords", () => {
    expect(checkNewPassword("1234567", "1234567")).toEqual({ ok: false, error: "tooShort" });
    expect(checkNewPassword("a".repeat(73), "a".repeat(73))).toEqual({ ok: false, error: "tooLong" });
    expect(checkNewPassword("studio-2026", "studio-2027")).toEqual({ ok: false, error: "mismatch" });
  });
  it("counts bytes for the upper limit, as bcrypt does", () => {
    expect(checkNewPassword("é".repeat(37), "é".repeat(37))).toEqual({ ok: false, error: "tooLong" });
  });
  it("refuses missing fields and files", () => {
    expect(checkNewPassword(null, null)).toEqual({ ok: false, error: "tooShort" });
    expect(checkNewPassword(new File([], "x"), "studio-2026")).toEqual({ ok: false, error: "tooShort" });
  });
});

describe("passwordErrorKey", () => {
  it("names the Supabase errors the user can fix", () => {
    expect(passwordErrorKey("same_password")).toBe("samePassword");
    expect(passwordErrorKey("weak_password")).toBe("weak");
    expect(passwordErrorKey("session_not_found")).toBe("linkExpired");
    expect(passwordErrorKey("reauthentication_needed")).toBe("linkExpired");
  });
  it("falls back to a generic message", () => {
    expect(passwordErrorKey("something_else")).toBe("failed");
    expect(passwordErrorKey(undefined)).toBe("failed");
  });
});

describe("an account protected by a phone code", () => {
  const verified = [{ status: "verified" }];
  it("must confirm the code before choosing a password", () => {
    expect(mustConfirmCode(verified, "aal1")).toBe(true);
    expect(mustConfirmCode(verified, null)).toBe(true);
  });
  it("goes straight to the form once confirmed, or without a phone code", () => {
    expect(mustConfirmCode(verified, "aal2")).toBe(false);
    expect(mustConfirmCode([{ status: "unverified" }], "aal1")).toBe(false);
    expect(mustConfirmCode(undefined, "aal1")).toBe(false);
  });
  it("is told so if Supabase refuses the password anyway", () => expect(passwordErrorKey("insufficient_aal")).toBe("needsCode"));
});
