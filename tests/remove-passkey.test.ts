import { expect, it, vi } from "vitest";
import { removePasskey } from "@/lib/passkeys";

const auth = (signOutError: object | null) => ({
  signOut: vi.fn(async () => ({ error: signOutError })), passkey: { delete: vi.fn(async () => ({ error: null })) },
});

it("signs the other devices out, then removes the passkey: a session it opened would outlive it", async () => {
  const a = auth(null);
  expect(await removePasskey(a, "k1")).toEqual({ error: null });
  expect(a.signOut).toHaveBeenCalledWith({ scope: "others" });
  expect(a.passkey.delete).toHaveBeenCalledWith({ passkeyId: "k1" });
  expect(a.signOut.mock.invocationCallOrder[0]).toBeLessThan(a.passkey.delete.mock.invocationCallOrder[0]);
});

it("keeps the passkey listed when the other devices can't be signed out, so it can be tried again", async () => {
  const a = auth({ code: "x" });
  expect(await removePasskey(a, "k1")).toEqual({ error: { code: "x" } });
  expect(a.passkey.delete).not.toHaveBeenCalled();
});
