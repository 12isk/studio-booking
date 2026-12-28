"use client";
import { useActionState } from "react";
import { saveRoom, toggleRoom, type RoomState } from "./actions";
import { inputCls, labelCls, primaryBtn } from "@/components/form-bits";
import { SubmitButton } from "@/components/pending";
import { fr } from "@/lib/i18n/fr";

const t = fr.rooms;

function Message({ state }: { state: RoomState }) {
  if (state.status === "saved") return <p key={state.at} role="status" className="text-[13px] text-ink-2">{t.saved}</p>;
  if (state.status === "error") return <p role="alert" className="text-[13px] text-rec-ink">{t[state.message ?? "failed"]}</p>;
  return null;
}

export function RoomForm({ slug, initial, sort = 0 }: { slug: string; initial?: { id: string; name: string; description: string }; sort?: number }) {
  const [state, action] = useActionState<RoomState, FormData>(saveRoom.bind(null, slug), { status: "idle" });
  return (
    // A new-room form empties after each save (the key changes); a refused one keeps what was typed.
    <form key={initial ? undefined : state.at} action={action} onReset={(e) => e.preventDefault()} className="grid grid-cols-1 gap-4">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : <input type="hidden" name="sort" value={sort} />}
      <label className="block">
        <span className={labelCls}>{t.name}</span>
        <input name="name" required minLength={2} maxLength={60} defaultValue={initial?.name} className={`${inputCls} max-md:h-11`} />
      </label>
      <label className="block">
        <span className={labelCls}>{t.description}</span>
        <input name="description" maxLength={240} defaultValue={initial?.description} className={`${inputCls} max-md:h-11`} />
        <span className="mt-1.5 block text-[13px] text-ink-3">{t.descriptionHint}</span>
      </label>
      <div className="flex items-center gap-4">
        <SubmitButton className={`${primaryBtn} max-md:h-11`}>{initial ? t.save : t.add}</SubmitButton>
        <Message state={state} />
      </div>
    </form>
  );
}

export function RoomToggle({ slug, id, active }: { slug: string; id: string; active: boolean }) {
  const [state, action] = useActionState<RoomState, FormData>(toggleRoom.bind(null, slug), { status: "idle" });
  return (
    <form action={action} className="flex flex-wrap items-center gap-x-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <SubmitButton className="h-9 rounded-lg px-3 text-[13px] text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised hover:text-ink disabled:opacity-60 max-md:h-11">{active ? t.hide : t.show}</SubmitButton>
      {state.status === "error" && <Message state={state} />}
    </form>
  );
}
