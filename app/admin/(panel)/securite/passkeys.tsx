"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { dangerBtn, primaryBtn } from "@/components/form-bits";
import { WaitButton } from "@/components/pending";
import { passkeyCancelled } from "@/lib/admin-rules";
import { fr } from "@/lib/i18n/fr";
import { removePasskey } from "@/lib/passkeys";
import { createBrowserSupabase } from "@/lib/supabase/browser";

const t = fr.admin.passkeys;
const small = "h-9 max-md:h-11 rounded-lg px-3 text-[13px]";
type Auth = ReturnType<typeof createBrowserSupabase>["auth"];

/** Runs in the browser: only the browser can talk to the device that holds the passkey. */
function usePasskeyCall(call: (auth: Auth) => Promise<{ error: object | null }>) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const run = () => start(async () => {
    setFailed(false);
    const error = await call(createBrowserSupabase().auth).then((r) => r.error, (e: object) => e);
    if (!error) router.refresh();
    else if (!passkeyCancelled(error)) setFailed(true);
  });
  return { run, pending, note: failed && <p role="alert" className="text-[13px] text-rec-ink">{t.failed}</p> };
}

export function AddPasskey() {
  const { run, pending, note } = usePasskeyCall((auth) => auth.registerPasskey());
  return (
    <div className="space-y-3">
      <WaitButton type="button" onClick={run} pending={pending} className={`${primaryBtn} max-md:h-11`}>{t.add}</WaitButton>
      {note}
    </div>
  );
}

export function RemovePasskey({ id, name }: { id: string; name: string }) {
  const { run, pending, note } = usePasskeyCall((auth) => removePasskey(auth, id));
  return (
    <details>
      <summary aria-label={`${t.remove} ${name}`} className={`${small} -ml-3 inline-flex cursor-pointer list-none items-center text-ink-2 transition-colors duration-150 ease-studio hover:bg-raised hover:text-ink [&::-webkit-details-marker]:hidden`}>{t.remove}</summary>
      <div className="mt-2 space-y-3 rounded-lg bg-raised p-4">
        <p className="text-[13px] text-ink-2">{t.removeWarning}</p>
        {note}
        <WaitButton type="button" onClick={run} pending={pending} className={dangerBtn}>{t.removeConfirm}</WaitButton>
      </div>
    </details>
  );
}
