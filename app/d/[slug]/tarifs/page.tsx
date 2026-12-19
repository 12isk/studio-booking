import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { getStudioContext } from "@/lib/dashboard";
import { createSessionClient } from "@/lib/supabase/server";
import { offeringPrice } from "@/lib/format";
import { currencyLabel, formatMoney, type Currency } from "@/lib/money";
import { toUnits } from "@/lib/offerings";
import { fr } from "@/lib/i18n/fr";
import { AddonForm, OfferingForm } from "./forms";
import { toggleAddon, toggleOffering } from "./actions";

const t = fr.prices;

export default function PricesPage({ params }: PageProps<"/d/[slug]/tarifs">) {
  return (
    <>
      <PageHeader title={t.title} />
      <main className="grid grid-cols-1 gap-12 px-6 py-8 md:px-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
        <Suspense fallback={null}><Prices params={params} /></Suspense>
      </main>
    </>
  );
}

const sectionTitle = "mb-3 text-[13px] text-ink-3";
const quietBtn = "h-8 rounded-lg px-3 text-[13px] text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised hover:text-ink";

async function Prices({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getStudioContext(slug);
  const owner = ctx.role === "owner";
  const currency = ctx.studio.currency as Currency;
  const cur = currencyLabel(currency);
  const supabase = await createSessionClient();
  const [{ data: rooms }, { data: offerings }, { data: addons }] = await Promise.all([
    supabase.from("rooms").select("id, name").eq("studio_id", ctx.studio.id).eq("is_active", true).order("sort"),
    supabase.from("offerings").select("id, name, kind, price_minor, duration_minutes, min_minutes, max_minutes, room_id, description, is_active, sort")
      .eq("studio_id", ctx.studio.id).order("sort").order("name"),
    supabase.from("addons").select("id, name, per_hour, price_minor, is_active").eq("studio_id", ctx.studio.id).order("name"),
  ]);
  const list = offerings ?? [];
  const activeCount = list.filter((o) => o.is_active).length;
  const roomName = (id: string | null) => (id ? rooms?.find((r) => r.id === id)?.name ?? "" : t.anyRoom);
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
                const canHide = !(o.is_active && ctx.studio.status === "live" && activeCount <= 1);
                return (
                  <li key={o.id} className={o.is_active ? "" : "bg-bg"}>
                    <details className="group">
                      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 px-4 py-2 [&::-webkit-details-marker]:hidden">
                        <div className="min-w-0 flex-1">
                          <p className={`truncate text-[14px] font-medium ${o.is_active ? "" : "text-ink-3"}`}>{o.name}</p>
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
                            slug={slug} rooms={rooms ?? []} currencyLabel={cur}
                            initial={{
                              id: o.id, name: o.name, kind: o.kind, price: toUnits(o.price_minor, currency),
                              hours: hours(o.duration_minutes), minHours: hours(o.min_minutes), maxHours: hours(o.max_minutes),
                              roomId: o.room_id ?? "", description: o.description ?? "",
                            }}
                          />
                          <form action={toggleOffering.bind(null, slug)} className="mt-4 flex items-center gap-3 border-t border-line pt-4">
                            <input type="hidden" name="id" value={o.id} />
                            <input type="hidden" name="active" value={String(!o.is_active)} />
                            {canHide ? <button className={quietBtn}>{o.is_active ? t.hide : t.show}</button> : <p className="text-[12px] text-ink-3">{t.lastActive}</p>}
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
                          <button className={quietBtn}>{a.is_active ? t.hide : t.show}</button>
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
            <OfferingForm slug={slug} rooms={rooms ?? []} currencyLabel={cur} sort={list.length} />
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

