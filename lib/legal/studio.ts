import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { StudioFacts } from "@/lib/i18n/legal/studio";
import { createAnonClient } from "@/lib/supabase/anon";
import { hostTag, type PublicStudio } from "@/lib/tenant";

/** The registered details, read apart from PUBLIC_COLUMNS: only the legal pages need them. */
async function getStudioLegal(host: string, studioId: string) {
  "use cache";
  cacheTag(hostTag(host));
  cacheLife("minutes");
  const { data, error } = await createAnonClient().from("studios")
    .select("legal_name, legal_form, legal_number, legal_address, legal_director").eq("id", studioId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function studioFacts(host: string, studio: PublicStudio): Promise<StudioFacts> {
  const legal = await getStudioLegal(host, studio.id);
  return {
    name: studio.name, country: studio.country, contactEmail: studio.contact_email, contactPhone: studio.contact_phone, address: studio.address,
    legalName: legal?.legal_name ?? null, legalForm: legal?.legal_form ?? null, legalNumber: legal?.legal_number ?? null,
    legalAddress: legal?.legal_address ?? null, director: legal?.legal_director ?? null,
  };
}
