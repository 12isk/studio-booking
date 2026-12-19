import { createSessionClient } from "@/lib/supabase/server";
import { fr } from "@/lib/i18n/fr";
import { RoomForm, RoomToggle } from "./forms";

const t = fr.rooms;

/** The studio's rooms: list, add, edit, hide. Shared by the settings page and the setup. */
export async function RoomsEditor({ slug, studioId, owner }: { slug: string; studioId: string; owner: boolean }) {
  const { data, error } = await (await createSessionClient()).from("rooms")
    .select("id, name, description, is_active, sort").eq("studio_id", studioId).order("sort").order("name");
  if (error) throw new Error(`rooms: ${error.message}`);
  return (
    <div className="space-y-8">
      {!owner && <p className="text-[14px] text-ink-2">{t.ownerOnly}</p>}
      {data.length === 0 ? <p className="text-[14px] text-ink-2">{t.empty}</p> : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {data.map((r) => (
            <li key={r.id} className={r.is_active ? "" : "bg-bg"}>
              <details className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 px-4 py-2 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[14px] font-medium ${r.is_active ? "" : "text-ink-3"}`}>{r.name}{r.is_active ? "" : ` · ${t.hidden}`}</span>
                    {r.description && <span className="block truncate text-[13px] text-ink-3">{r.description}</span>}
                  </span>
                  {owner && <span className="text-[13px] text-ink-2 group-open:text-ink">{t.edit}</span>}
                </summary>
                {owner && (
                  <div className="border-t border-line px-4 py-5">
                    <RoomForm slug={slug} initial={{ id: r.id, name: r.name, description: r.description ?? "" }} />
                    <div className="mt-4 border-t border-line pt-3"><RoomToggle slug={slug} id={r.id} active={r.is_active} /></div>
                  </div>
                )}
              </details>
            </li>
          ))}
        </ul>
      )}
      {owner && (
        <section>
          <h2 className="mb-3 text-[13px] text-ink-3">{t.addTitle}</h2>
          <RoomForm slug={slug} sort={Math.max(-1, ...data.map((r) => r.sort)) + 1} />
        </section>
      )}
    </div>
  );
}
