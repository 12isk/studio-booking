import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell";
import { FormBones, Loading, RowBones } from "@/components/skeleton";
import { listCodes } from "@/lib/admin";
import { codeStatus } from "@/lib/admin-rules";
import { fill } from "@/lib/i18n/fill";
import { fr } from "@/lib/i18n/fr";
import { onDay } from "../format";
import { CancelCode, CreateCode } from "./forms";

const t = fr.admin.codesPage;

export default function CodesPage() {
  return (
    <>
      <PageHeader title={fr.admin.codes} />
      <main className="max-w-[760px] px-6 py-8 md:px-8">
        <Suspense fallback={<Loading>
          <p className="mb-8 text-[14px] leading-relaxed text-ink-2">{t.intro}</p>
          <FormBones fields={1} /><div className="mt-8"><RowBones /></div>
        </Loading>}><Codes /></Suspense>
      </main>
    </>
  );
}

async function Codes() {
  const codes = await listCodes();
  const now = new Date();
  return (
    <div className="space-y-8">
      <p className="text-[14px] leading-relaxed text-ink-2">{t.intro}</p>
      <CreateCode />
      {codes.length === 0 ? <p className="text-[14px] text-ink-2">{t.empty}</p> : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {codes.map((c) => {
            const status = codeStatus(c, now);
            return (
              <li key={c.id} className="px-4 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                  <p className="min-w-0 break-words text-[14px] font-medium">{c.note ?? t.noNote}</p>
                  <p className={`timecode text-[14px] ${status === "free" ? "" : "text-ink-3"}`}>{c.code}</p>
                </div>
                <p className="mt-0.5 text-[13px] text-ink-2">{fill(t.status[status], { date: onDay(c.expiresAt), studio: c.studioSlug ?? "" })}</p>
                {status === "free" && <CancelCode id={c.id} name={c.note ?? c.code} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
