import { describe, expect, it } from "vitest";
import { adminDoor, showsCodeForm } from "@/lib/admin-rules";

describe("adminDoor", () => {
  it.each([
    [false, "none", "signin"], [false, "ok", "signin"],
    [true, "none", "notFound"], [true, "needs_code", "verify"], [true, "ok", "open"],
    [true, "", "notFound"], [true, "OK", "notFound"],
  ] as const)("signed in %s, state %j: %s", (signedIn, state, door) => expect(adminDoor(signedIn, state)).toBe(door));
});

describe("showsCodeForm", () => {
  it("asks for the code until the session is strong", () => expect(showsCodeForm("needs_code", "aal1", false)).toBe(true));
  it("lets a passkey session through", () => expect(showsCodeForm("ok", "aal1", false)).toBe(false));
  it("still asks a passkey session when a page needs the code itself", () => expect(showsCodeForm("ok", "aal1", true)).toBe(true));
  it("never asks twice", () => expect(showsCodeForm("ok", "aal2", true)).toBe(false));
});
