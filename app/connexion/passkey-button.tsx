"use client";
import { useState } from "react";
import { KeyRound } from "lucide-react";
import { WaitButton } from "@/components/pending";
import { passkeyCancelled } from "@/lib/admin-rules";
import { fr } from "@/lib/i18n/fr";
import { safeRedirectPath } from "@/lib/redirect";
import { createBrowserSupabase } from "@/lib/supabase/browser";

/** Signs in with the device's passkey, without a password or a code. Shown only on the way to the admin. */
export function PasskeyButton({ next }: { next: string }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signIn() {
    setPending(true);
    setFailed(false);
    const error = await createBrowserSupabase().auth.signInWithPasskey().then((r) => r.error, (e: object) => e);
    // A full load, so the server sees the new session's cookies.
    if (!error) return window.location.assign(safeRedirectPath(next, window.location.origin));
    setPending(false);
    setFailed(!passkeyCancelled(error));
  }

  return (
    <div>
      <WaitButton type="button" onClick={signIn} pending={pending}
        className="flex h-10 max-md:h-11 w-full items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface text-[15px] font-medium text-ink transition-[background-color,transform] duration-150 ease-studio hover:bg-raised active:scale-[0.99] disabled:opacity-60">
        <KeyRound size={16} strokeWidth={1.5} />{fr.admin.passkeys.signIn}
      </WaitButton>
      {failed && <p role="alert" className="mt-3 text-[13px] text-rec-ink">{fr.admin.passkeys.signInFailed}</p>}
      <div className="my-6 flex items-center gap-3 text-[13px] text-ink-3">
        <span className="h-px flex-1 bg-line-strong" />{fr.auth.or}<span className="h-px flex-1 bg-line-strong" />
      </div>
    </div>
  );
}
