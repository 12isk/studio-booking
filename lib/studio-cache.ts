import "server-only";
import { revalidateTag, updateTag } from "next/cache";
import { env } from "@/lib/env";
import { hostTag } from "@/lib/tenant";
import { createSessionClient } from "@/lib/supabase/server";
import type { AdminClient } from "@/lib/booking-email";

async function studioHosts(studioId: string, slug: string, client?: AdminClient): Promise<string[]> {
  const supabase = client ?? await createSessionClient();
  const { data } = await supabase.from("studio_domains").select("hostname").eq("studio_id", studioId);
  return [`${slug}.${env.rootDomain}`, ...(data ?? []).map((d) => d.hostname)];
}

/** After a settings change, refresh the cached public pages on every host of the studio: guests may see the old
 *  page once more. Webhooks have no signed-in user: they pass the admin client. */
export async function revalidateStudioHosts(studioId: string, slug: string, client?: AdminClient) {
  for (const h of await studioHosts(studioId, slug, client)) revalidateTag(hostTag(h), "max");
}

/** When the old page must not show even once (a cached 404 after going live). Server actions only. */
export async function expireStudioHosts(studioId: string, slug: string) {
  for (const h of await studioHosts(studioId, slug)) updateTag(hostTag(h));
}
