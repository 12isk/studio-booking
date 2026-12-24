import { describe, expect, it } from "vitest";
import { passkeyCancelled, passkeyTooOld, showsPasskey } from "@/lib/admin-rules";

describe("showsPasskey", () => {
  it.each([
    ["/admin", true], ["/admin/codes", true], ["/admin?x=1", true],
    [undefined, false], ["/d", false], ["/administrer", false], ["//admin", false], ["https://evil.example/admin", false],
  ] as const)("%s: %s", (next, shown) => expect(showsPasskey(next)).toBe(shown));
});

describe("passkeyTooOld", () => {
  const at = (h: number) => `2027-01-01T0${h}:00:00Z`;
  it("is true when a passkey was added before the authenticator app, or at the same moment", () => {
    expect(passkeyTooOld([at(3), at(1)], at(2))).toBe(true);
    expect(passkeyTooOld([at(2)], at(2))).toBe(true);
  });
  it("is false when all came after", () => expect(passkeyTooOld([at(3), at(4)], at(2))).toBe(false));
  it("is true when no confirmation is recorded, like the database", () => expect(passkeyTooOld([at(3)], null)).toBe(true));
  it("is false without passkeys", () => expect(passkeyTooOld([], null)).toBe(false));
});

describe("passkeyCancelled", () => {
  const wrapped = (name: string) => Object.assign(new Error("x"), { code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", cause: Object.assign(new Error("x"), { name }) });
  it("knows a closed prompt", () => {
    expect(passkeyCancelled(wrapped("NotAllowedError"))).toBe(true);
    expect(passkeyCancelled({ code: "ERROR_CEREMONY_ABORTED" })).toBe(true);
  });
  it("is false for a real failure", () => {
    expect(passkeyCancelled(wrapped("SecurityError"))).toBe(false);
    expect(passkeyCancelled({ code: "webauthn_verification_failed" })).toBe(false);
  });
});
