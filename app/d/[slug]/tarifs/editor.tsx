import { createSessionClient } from "@/lib/supabase/server";
import { offeringPrice } from "@/lib/format";
import { currencyLabel, formatMoney, type Currency } from "@/lib/money";
import { roomChoices, toUnits } from "@/lib/offerings";
import { fr } from "@/lib/i18n/fr";
import { AddonForm, NewOffering, OfferingForm } from "./forms";
import { toggleAddon, toggleOffering } from "./actions";
import { SubmitButton } from "@/components/pending";

const t = fr.prices;

const sectionTitle = "mb-3 text-[13px] text-ink-3";
const quietBtn = "h-8 rounded-lg px-3 text-[13px] text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised hover:text-ink";

/** Services and options: the lists, then the forms to add one. Shared by the settings page and the setup, which also
 *  offers starting points. */
export async function PricesEditor({ studio, owner, presets = false }: { studio: { id: string; slug: string; currency: string; status: string }; owner: boolean; presets?: boolean }) {
  const { slug } = studio;
  const currency = studio.currency as Currency;
  const cur = currencyLabel(currency);
  const supabase = await createSessionClient();
  const [{ data: rooms }, { data: offerings }, { data: addons }] = await Promise.all([
    supabase.from("rooms").select("id, name, is_active").eq("studio_id", studio.id).order("sort"),
    supabase.from("offerings").select("id, name, kind, price_minor, duration_minutes, min_minutes, max_minutes, room_id, description, is_active, sort")
      .eq("studio_id", studio.id).order("sort").order("name"),
    supabase.from("addons").select("id, name, per_hour, price_minor, is_active").eq("studio_id", studio.id).order("name"),
  ]);
  const list = offerings ?? [];
  const activeCount = list.filter((o) => o.is_active).length;
  const all = (rooms ?? []).map((r) => ({ ...r, name: r.is_active ? r.name : `${r.name} (${fr.rooms.hidden.toLowerCase()})` }));
  const roomName = (id: string | null) => (id ? all.find((r) => r.id === id)?.name ?? "" : t.anyRoom);
  const hours = (m: number | null) => (m ? m / 60 : "");

  return (
    <>
      <div className="space-y-12">
        {!owner && <p className="text-[14px] text-ink-2">{t.ownerOnly}</p>}
        <section>
          <h2 className={sectionTitle}>{t.offerings}</h2>
          {list.length === 0 ? (
            <p className="text-[14px] text-ink-2">{t.empty}</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {list.map((o) => {
                const canHide = !(o.is_active && studio.status === "live" && activeCount <= 1);
                return (
                  <li key={o.id} className={o.is_active ? "" : "bg-bg"}>
                    <details className="group">
                      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 px-4 py-2 [&::-webkit-details-marker]:hidden">
                        <div className="min-w-0 flex-1">
                          <p className={`text-[14px] font-medium sm:truncate ${o.is_active ? "" : "text-ink-3"}`}>{o.name}</p>
                          <p className="truncate text-[13px] text-ink-3">
                            {t.kinds[o.kind]} · {roomName(o.room_id)}{o.is_active ? "" : ` · ${t.hidden}`}
                          </p>
                        </div>
                        <span className="timecode shrink-0 text-[13px] text-ink">
                          {offeringPrice({ id: o.id, name: o.name, kind: o.kind, priceMinor: o.price_minor, durationMinutes: o.duration_minutes, minMinutes: o.min_minutes, maxMinutes: o.max_minutes, roomId: o.room_id, description: o.description }, currency, "fr", fr.booking)}
                        </span>
                        {owner && <span className="text-[13px] text-ink-2 group-open:text-ink">{t.edit}</span>}
                      </summary>
                      {owner && (
                        <div className="border-t border-line px-4 py-5">
                          <OfferingForm
                            slug={slug} rooms={roomChoices(all, o.room_id ?? "")} currencyLabel={cur}
                            initial={{
                              id: o.id, name: o.name, kind: o.kind, price: toUnits(o.price_minor, currency),
                              hours: hours(o.duration_minutes), minHours: hours(o.min_minutes), maxHours: hours(o.max_minutes),
                              roomId: o.room_id ?? "", description: o.description ?? "",
                            }}
                          />
                          <form action={toggleOffering.bind(null, slug)} className="mt-4 flex items-center gap-3 border-t border-line pt-4">
                            <input type="hidden" name="id" value={o.id} />
                            <input type="hidden" name="active" value={String(!o.is_active)} />
                            {canHide ? <SubmitButton className={quietBtn}>{o.is_active ? t.hide : t.show}</SubmitButton> : <p className="text-[12px] text-ink-3">{t.lastActive}</p>}
                          </form>
                        </div>
                      )}
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <h2 className={sectionTitle}>{t.addons}</h2>
          {(addons ?? []).length === 0 ? (
            <p className="text-[14px] text-ink-2">{t.emptyAddons}</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {(addons ?? []).map((a) => (
                <li key={a.id} className={a.is_active ? "" : "bg-bg"}>
                  <details className="group">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-4 px-4 py-2 [&::-webkit-details-marker]:hidden">
                      <span className={`min-w-0 flex-1 truncate text-[14px] font-medium ${a.is_active ? "" : "text-ink-3"}`}>{a.name}{a.is_active ? "" : ` · ${t.hidden}`}</span>
                      <span className="timecode text-[13px] text-ink">{formatMoney(a.price_minor, currency, "fr")}{a.per_hour ? ` ${fr.booking.perHour}` : ""}</span>
                      {owner && <span className="text-[13px] text-ink-2 group-open:text-ink">{t.edit}</span>}
                    </summary>
                    {owner && (
                      <div className="border-t border-line px-4 py-5">
                        <AddonForm slug={slug} currencyLabel={cur} initial={{ id: a.id, name: a.name, price: toUnits(a.price_minor, currency), perHour: a.per_hour }} />
                        <form action={toggleAddon.bind(null, slug)} className="mt-4 border-t border-line pt-4">
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="active" value={String(!a.is_active)} />
                          <SubmitButton className={quietBtn}>{a.is_active ? t.hide : t.show}</SubmitButton>
                        </form>
                      </div>
                    )}
                  </details>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {owner && (
        <aside className="space-y-12">
          <section>
            <h2 className={sectionTitle}>{t.add}</h2>
            <NewOffering slug={slug} rooms={roomChoices(all, "")} currencyLabel={cur} sort={list.length} presets={presets} />
          </section>
          <section>
            <h2 className={sectionTitle}>{t.addAddon}</h2>
            <AddonForm slug={slug} currencyLabel={cur} />
          </section>
        </aside>
      )}
    </>
  );
}

