import { createHash, randomBytes, randomInt } from "node:crypto";
import { z } from "zod";

export const CODE_TTL_MINUTES = 10;
export const CODE_MAX_ATTEMPTS = 5;
export const CODES_PER_HOUR = 3;
export const SESSION_MINUTES = 30;
export const SESSION_COOKIE = "lookup_session";

export const CodeInput = z.string().trim().regex(/^\d{6}$/);

export function newCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function sha256Hex(s: string): string {
  return createHash("sha256").update(s, "utf8").digest("hex");
}

/** Stored hash of a code: bound to its row so one hash can't be replayed on another row. */
export function codeHash(lookupId: string, code: string): string {
  return sha256Hex(`${lookupId}:${code}`);
}

export function codeRequestAllowed(recentCount: number): boolean {
  return recentCount < CODES_PER_HOUR;
}
