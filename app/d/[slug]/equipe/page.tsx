import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { FormBones, Loading, RowBones } from "@/components/skeleton";
import { getStudioContext } from "@/lib/dashboard";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSessionClient } from "@/lib/supabase/server";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { InviteForm, MemberActions, PendingActions } from "./forms";

const t = fr.team;

export default function TeamPage({ params }: PageProps<"/d/[slug]/equipe">) {
  return (
    <>
      <PageHeader title={t.title} />
      <main className="max-w-[704px] px-6 py-8 md:px-8">
        <Suspense fallback={<Loading>
          <p className="mb-3 text-[14px] font-medium">{t.members}</p><RowBones rows={2} row="min-h-[105px] p-4" />
          <p className="mt-10 mb-3 text-[14px] font-medium">{t.inviteTitle}</p><FormBones hint />
        </Loading>}><Team params={params} /></Suspense>
      </main>
    </>
  );
}

async function Team({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { role, studio, userId } = await getStudioContext(slug);
  if (role !== "owner") return <p className="text-[14px] text-ink-2">{t.errors.ownerOnly}</p>;

  const [team, pending] = await Promise.all([
    (await createSessionClient()).rpc("studio_team", { p_studio: studio.id }),
    createAdminClient().from("invitations").select("id, email, role, expires_at")
      .eq("studio_id", studio.id).eq("kind", "member").is("accepted_at", null).order("created_at"),
  ]);
  if (team.error || pending.error) throw new Error(`team: ${(team.error ?? pending.error)!.message}`);
  const date = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: studio.timezone });
  const now = new Date();

  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-3 text-[14px] font-medium">{t.members}</h2>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {team.data.map((m) => (
            <li key={m.user_id} className="p-4">
              <p className="break-all text-[14px]">{m.email}{m.user_id === userId && <span className="text-ink-3"> {t.you}</span>}</p>
              <p className="mt-0.5 mb-1 text-[13px] text-ink-2">{t.roles[m.role]} · {fill(t.since, { date: date.format(new Date(m.created_at)) })}</p>
              <MemberActions key={m.role} slug={slug} user={m.user_id} email={m.email} role={m.role} you={m.user_id === userId} />
            </li>
          ))}
        </ul>
      </section>

      {pending.data.length > 0 && (
        <section>
          <h2 className="mb-3 text-[14px] font-medium">{t.pending}</h2>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {pending.data.map((i) => (
              <li key={i.id} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="break-all text-[14px]">{i.email}</p>
                  <p className="mt-0.5 text-[13px] text-ink-2">{t.roles[i.role!]} · {new Date(i.expires_at) <= now ? t.expired : fill(t.until, { date: date.format(new Date(i.expires_at)) })}</p>
                </div>
                <PendingActions slug={slug} id={i.id} email={i.email} role={i.role!} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-[14px] font-medium">{t.inviteTitle}</h2>
        <InviteForm slug={slug} />
      </section>
    </div>
  );
}
