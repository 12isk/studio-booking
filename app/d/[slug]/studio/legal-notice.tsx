import Link from "next/link";
import { getStudioContext } from "@/lib/dashboard";
import { fr } from "@/lib/i18n/fr";
import { legalMissing } from "@/lib/legal/input";
import { createSessionClient } from "@/lib/supabase/server";

/** At the top of a live studio's dashboard until its legal notice is complete. A reminder only: nothing closes. */
export async function LegalNotice({ slug }: { slug: string }) {
  const { studio, role, asAdmin } = await getStudioContext(slug);
  if (role !== "owner" || asAdmin || studio.status !== "live") return null;
  const { data, error } = await (await createSessionClient()).from("studios")
    .select("legal_name, legal_number, legal_address").eq("id", studio.id).single();
  if (error) console.error("legal notice", error); // the dashboard matters more
  if (!data || !legalMissing(data)) return null;
  return (
    <div role="status" className="border-b border-line bg-raised px-6 py-3 text-[14px]">
      {fr.legalSettings.notice}{" "}
      <Link href={`/d/${slug}/studio#mentions`} className="underline underline-offset-4 max-md:flex max-md:min-h-11 max-md:items-center">{fr.legalSettings.noticeLink}</Link>
    </div>
  );
}
