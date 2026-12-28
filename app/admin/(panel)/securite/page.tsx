import { Suspense } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { primaryBtn } from "@/components/form-bits";
import { Loading, RowBones } from "@/components/skeleton";
import { requireAdmin } from "@/lib/admin";
import { passkeyTooOld } from "@/lib/admin-rules";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { onDay } from "../format";
import { AddPasskey, RemovePasskey } from "./passkeys";

const t = fr.admin.passkeys;

export default function SecurityPage() {
  return (
    <>
      <PageHeader title={fr.admin.security} />
      <main className="max-w-[760px] px-6 py-8 md:px-8">
        <Suspense fallback={<Loading>
          <p className="mb-8 text-[14px] leading-relaxed text-ink-2">{t.intro}</p>
          <p className="mb-3 text-[14px] font-medium">{t.list}</p><RowBones rows={2} />
        </Loading>}><Passkeys /></Suspense>
      </main>
    </>
  );
}

async function Passkeys() {
  const { supabase } = await requireAdmin();
  const [{ data: keys, error }, { data: confirmedAt, error: noDate }, { data: level }] = await Promise.all([
    supabase.auth.passkey.list(), supabase.rpc("admin_code_date"), supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);
  if (error || !keys) {
    console.error("admin passkeys", error?.code);
    return <p role="alert" className="text-[14px] text-rec-ink">{t.failed}</p>;
  }
  if (noDate) console.error("admin code date", noDate.code);
  // Supabase asks for the code itself (aal2) to add or remove a passkey; a passkey session doesn't have it.
  const canChange = level?.currentLevel === "aal2";
  const old = !noDate && passkeyTooOld(keys.map((k) => k.created_at), confirmedAt);
  return (
    <div className="space-y-8">
      <p className="text-[14px] leading-relaxed text-ink-2">{t.intro}</p>
      {old && <p role="status" className="rounded-xl border border-line bg-raised p-4 text-[14px] leading-relaxed">{t.old}</p>}
      <section>
        <h2 className="mb-3 text-[14px] font-medium">{t.list}</h2>
        {keys.length === 0 ? <p className="text-[14px] text-ink-2">{t.empty}</p> : (
          <ul className="divide-y divide-line rounded-xl border border-line">
            {keys.map((k) => (
              <li key={k.id} className="px-4 py-3">
                <p className="break-words text-[14px] font-medium">{k.friendly_name || t.unnamed}</p>
                <p className="mt-0.5 text-[13px] text-ink-2">
                  {fill(t.added, { date: onDay(new Date(k.created_at)) })} · {k.last_used_at ? fill(t.used, { date: onDay(new Date(k.last_used_at)) }) : t.neverUsed}
                </p>
                {canChange && <RemovePasskey id={k.id} name={k.friendly_name || t.unnamed} />}
              </li>
            ))}
          </ul>
        )}
      </section>
      {canChange ? <AddPasskey /> : (
        <div className="space-y-4">
          <p className="text-[14px] leading-relaxed text-ink-2">{t.needsCode}</p>
          <Link href="/admin/verification?next=/admin/securite" className={`${primaryBtn} max-md:h-11`}>{t.enterCode}</Link>
        </div>
      )}
    </div>
  );
}
