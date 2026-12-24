import "server-only";
import type { AdminClient } from "@/lib/booking-email";

/** The studio's owners and their sign-in email. A read error is logged and gives nobody. */
export async function ownerEmails(admin: AdminClient, studioId: string): Promise<{ id: string; email: string }[]> {
  const { data, error } = await admin.from("studio_members").select("user_id").eq("studio_id", studioId).eq("role", "owner");
  if (error) console.error(`owners ${studioId}`, error);
  const owners: { id: string; email: string }[] = [];
  for (const { user_id } of data ?? []) {
    const { data: found } = await admin.auth.admin.getUserById(user_id);
    if (found.user?.email) owners.push({ id: user_id, email: found.user.email });
  }
  return owners;
}
