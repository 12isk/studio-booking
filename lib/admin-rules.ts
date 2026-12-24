// Pure rules of the platform admin. The database decides who is an admin (is_platform_admin); these only say what to show.

export type AdminDoor = "signin" | "notFound" | "verify" | "open";

/** Where someone who asks for an admin page goes. `state` is the answer of admin_state(); anything unknown is a no. */
export function adminDoor(signedIn: boolean, state: string): AdminDoor {
  if (!signedIn) return "signin";
  return state === "ok" ? "open" : state === "needs_code" ? "verify" : "notFound";
}

/** The code page: `asked` is true when a page sent the admin there. A passkey opens the admin without a code, but
 *  Supabase still wants the code (aal2) to add or remove a passkey. */
export const showsCodeForm = (state: string, aal: string | null, asked: boolean) =>
  state === "needs_code" || (state === "ok" && asked && aal !== "aal2");
