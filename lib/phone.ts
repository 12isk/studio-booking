import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

/** E.164 from what a person typed; the studio's country is the default for local numbers. */
export function toE164(raw: string, country: string): string | null {
  const p = parsePhoneNumberFromString(raw, country as CountryCode);
  return p?.isValid() ? p.number : null;
}
