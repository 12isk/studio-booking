import { Suspense } from "react";
import { connection } from "next/server";
import { PageHeader } from "@/components/app-shell";
import { SubmitButton } from "@/components/pending";
import { ButtonBone, FieldBone, Loading, RowBones } from "@/components/skeleton";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { localDateOf, parseRange } from "@/lib/time";
import { clock, dayLabel } from "@/lib/format";
import { fr } from "@/lib/i18n/fr";
import { BlockForm } from "../forms";
import { deleteBlock } from "../actions";

const t = fr.cal;

export default function BlocksPage({ params }: PageProps<"/d/[slug]/blocages">) {
  return (
    <>
      <PageHeader title={t.blocks} />
      <main className="grid gap-10 px-6 py-8 md:px-8 xl:grid-cols-[minmax(0,640px)_minmax(0,1fr)]">
        <Suspense fallback={<Loading>
          <div className="grid max-w-[640px] grid-cols-2 content-start gap-4">
            <FieldBone control="h-10" className="col-span-2 sm:col-span-1" /><FieldBone control="h-10" className="col-span-2 sm:col-span-1" />
            <FieldBone control="h-10" /><FieldBone control="h-10" /><FieldBone control="h-10" className="col-span-2" />
            <ButtonBone className="h-10 w-28 rounded-lg" />
          </div>
          <div><p className="mb-3 text-[13px] text-ink-3">{t.upcoming}</p><RowBones /></div>
        </Loading>}><Blocks params={params} /></Suspense>
      </main>
    </>
  );
}

async function Blocks({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await connection();
  const ctx = await getStudioContext(slug);
  const tz = ctx.studio.timezone;
  const supabase = await createSessionClient();
  const [{ data: rooms }, { data: blocks }] = await Promise.all([
    supabase.from("rooms").select("id, name").eq("studio_id", ctx.studio.id).eq("is_active", true).order("sort"),
    supabase.from("blocked_slots").select("id, room_id, during, reason").eq("studio_id", ctx.studio.id)
      .overlaps("during", `[${new Date().toISOString()},infinity)`).limit(100),
  ]);
  const roomName = (id: string | null) => (id ? rooms?.find((r) => r.id === id)?.name ?? "—" : t.allRooms);
  const upcoming = (blocks ?? []).map((b) => ({ ...b, ...parseRange(b.during) })).sort((a, b) => a.start.getTime() - b.start.getTime());

  return (
    <>
      <section>
        <BlockForm slug={slug} rooms={rooms ?? []} today={localDateOf(new Date(), tz)} />
      </section>
      <section>
        <h2 className="mb-3 text-[13px] text-ink-3">{t.upcoming}</h2>
        {upcoming.length === 0 ? (
          <p className="text-[14px] text-ink-2">{t.noBlocks}</p>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {upcoming.map((b) => (
              <li key={b.id} className="flex min-h-14 items-center gap-4 px-4 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">{b.reason || t.blocked}</p>
                  <p className="text-[13px] text-ink-3">
                    {roomName(b.room_id)} · <span className="first-letter:uppercase">{dayLabel(localDateOf(b.start, tz), "fr")}</span>{" "}
                    <span className="timecode">{clock(b.start, tz)}–{clock(b.end, tz)}</span>
                  </p>
                </div>
                <form action={deleteBlock.bind(null, slug)}>
                  <input type="hidden" name="id" value={b.id} />
                  <SubmitButton className="h-8 rounded-lg px-3 text-[13px] text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised hover:text-ink">{t.remove}</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
