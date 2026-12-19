"use client";
import { useActionState } from "react";
import { cancelInvite, changeRole, invite, removeMember, type TeamState } from "./actions";
import { inputCls, labelCls, primaryBtn } from "@/components/form-bits";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";

const t = fr.team;
const idle: TeamState = { status: "idle" };
const quiet = "h-9 rounded-lg px-3 text-[13px] text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised hover:text-ink disabled:opacity-60 max-md:h-11";

const Refused = ({ state }: { state: TeamState }) =>
  state.status === "error" ? <p role="alert" className="text-[13px] text-rec-ink">{t.errors[state.message ?? "failed"]}</p> : null;

export function InviteForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState<TeamState, FormData>(invite.bind(null, slug), idle);
  return (
    // Empties once the invitation is sent (the key changes); a refused one keeps what was typed.
    <form key={state.at} action={action} onReset={(e) => e.preventDefault()} className="grid grid-cols-1 gap-4">
      <label className="block">
        <span className={labelCls}>{t.email}</span>
        <input name="email" type="email" required maxLength={254} autoComplete="off" className={`${inputCls} max-md:h-11`} />
      </label>
      <label className="block">
        <span className={labelCls}>{t.role}</span>
        <select name="role" defaultValue="staff" className={`${inputCls} max-md:h-11`}>
          <option value="staff">{t.roles.staff}</option>
          <option value="owner">{t.roles.owner}</option>
        </select>
        <span className="mt-1.5 block text-[13px] text-ink-3">{t.staffLimits}</span>
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={pending} className={`${primaryBtn} max-md:h-11`}>{t.invite}</button>
        {state.status === "done" && <p role="status" className="text-[13px] text-ink-2">{t.sent}</p>}
        <Refused state={state} />
      </div>
    </form>
  );
}

export function PendingActions({ slug, id, email, role }: { slug: string; id: string; email: string; role: "owner" | "staff" }) {
  const [sent, resend, resending] = useActionState<TeamState, FormData>(invite.bind(null, slug), idle);
  const [cancelled, cancel, cancelling] = useActionState<TeamState, FormData>(cancelInvite.bind(null, slug), idle);
  return (
    <div className="-ml-3 flex flex-wrap items-center sm:ml-0">
      <form action={resend}>
        <input type="hidden" name="email" value={email} /><input type="hidden" name="role" value={role} />
        <button disabled={resending || cancelling} aria-label={`${t.resend} ${email}`} className={quiet}>{t.resend}</button>
      </form>
      <form action={cancel}>
        <input type="hidden" name="id" value={id} />
        <button disabled={resending || cancelling} aria-label={`${t.cancel} ${email}`} className={quiet}>{t.cancel}</button>
      </form>
      <Refused state={sent} /><Refused state={cancelled} />
    </div>
  );
}

export function MemberActions({ slug, user, email, role, you }: { slug: string; user: string; email: string; role: "owner" | "staff"; you: boolean }) {
  const [changed, change, changing] = useActionState<TeamState, FormData>(changeRole.bind(null, slug), idle);
  const [removed, remove, removing] = useActionState<TeamState, FormData>(removeMember.bind(null, slug), idle);
  return (
    <details className="group">
      <summary aria-label={`${t.manage} ${email}`} className={`${quiet} -ml-3 inline-flex cursor-pointer list-none items-center sm:ml-0 [&::-webkit-details-marker]:hidden`}>{t.manage}</summary>
      <div className="mt-2 space-y-4 rounded-lg bg-raised p-4">
        <form action={change} className="flex flex-wrap items-center gap-3">
          <input type="hidden" name="user" value={user} />
          <input type="hidden" name="role" value={role === "owner" ? "staff" : "owner"} />
          <button disabled={changing || removing} className="h-9 rounded-lg border border-line-strong bg-surface px-3 text-[13px] disabled:opacity-60 max-md:h-11">{role === "owner" ? t.makeStaff : t.makeOwner}</button>
          <Refused state={changed} />
        </form>
        <form action={remove} className="border-t border-line pt-4">
          <input type="hidden" name="user" value={user} />
          <p className="mb-3 text-[13px] text-ink-2">{you ? t.leaveWarning : fill(t.removeWarning, { email })}</p>
          <div className="flex flex-wrap items-center gap-3">
            <button disabled={changing || removing} className="h-9 rounded-lg border border-line-strong bg-surface px-3 text-[13px] text-rec-ink disabled:opacity-60 max-md:h-11">{you ? t.leave : t.remove}</button>
            <Refused state={removed} />
          </div>
        </form>
      </div>
    </details>
  );
}
