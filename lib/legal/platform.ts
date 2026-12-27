import type { PlatformIdentity } from "@/lib/i18n/legal/platform";

/** Who runs Studio Booking. Nothing is registered yet, so /mentions-legales and /conditions are 404 and nothing links
 *  to them. Once registered (and the text reviewed), fill this in, for example:
 *  { name: "…", form: "SARL au capital de …", number: "RCCM …", address: "…", director: "…", email: "…", law: "ivoirien" } */
export const PLATFORM_LEGAL = null as PlatformIdentity | null;
