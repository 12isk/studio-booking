import Link from "next/link";
import { getStudioContext } from "@/lib/dashboard";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { createSessionClient } from "@/lib/supabase/server";

const t = fr.admin.support;

/** On every page of a studio the platform admin opened (dashboard and setup): whose it is, and the way out. */
export async function AdminBar({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  // Signed out: the page itself sends them to sign in and back.
  const { data: { user } } = await (await createSessionClient()).auth.getUser();
  if (!user) return null;
  const { studio, asAdmin } = await getStudioContext(slug);
  if (!asAdmin) return null;
  return (
    <div className="flex items-center justify-between gap-4 bg-ink px-6 text-[14px] text-on-ink">
      <p className="py-2.5">{fill(t.banner, { studio: studio.name })}</p>
      <Link href={`/admin/studios/${slug}`} className="inline-flex h-11 shrink-0 items-center underline underline-offset-4">{t.leave}</Link>
    </div>
  );
}
