import "server-only";
import { revalidateTag } from "next/cache";
import { env } from "@/lib/env";
import { hostTag } from "@/lib/tenant";
import { createSessionClient } from "@/lib/supabase/server";

/** After a settings change, refresh the cached public pages on every host of the studio. */
export async function revalidateStudioHosts(studioId: string, slug: string) {
  const supabase = await createSessionClient();
  const { data } = await supabase.from("studio_domains").select("hostname").eq("studio_id", studioId);
  const hosts = [`${slug}.${env.rootDomain}`, ...(data ?? []).map((d) => d.hostname)];
  for (const h of hosts) revalidateTag(hostTag(h), "max");
}
