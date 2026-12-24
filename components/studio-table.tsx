import Link from "next/link";
import { fr } from "@/lib/i18n/fr";
import { RecDot } from "@/components/logo";

import type { MyStudio } from "@/lib/my-studios";

type StudioRow = MyStudio;

export function StatusLabel({ status }: { status: StudioRow["status"] }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ink-2">
      {status === "live" ? (
        <RecDot />
      ) : (
        <span aria-hidden="true" className={`size-2 rounded-full border border-ink-3 ${status === "suspended" ? "bg-ink-3" : ""}`} />
      )}
      {fr.dashboard[status]}
    </span>
  );
}

export function StudioTable({ studios, rootDomain }: { studios: StudioRow[]; rootDomain: string }) {
  const cols = "grid-cols-[1fr_auto] sm:grid-cols-[1.2fr_1fr_140px]";
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <div className={`grid ${cols} gap-4 border-b border-line bg-raised/60 px-4 py-2.5 text-[12px] text-ink-3`}>
        <span>{fr.shell.studios}</span>
        <span className="hidden sm:block">{fr.shell.host}</span>
        <span>{fr.shell.status}</span>
      </div>
      <ul className="divide-y divide-line">
        {studios.map((s) => {
          // An owner's unfinished studio opens its setup where they stopped.
          const unfinished = s.status === "draft" && s.role === "owner";
          return (
          <li key={s.id}>
            <Link href={unfinished ? `/onboarding/${s.slug}/${s.onboarding_step}` : `/d/${s.slug}`} className={`grid h-12 ${cols} items-center gap-4 px-4 transition-colors duration-150 ease-studio hover:bg-raised/60`}>
              <span className="truncate text-[14px] font-medium">{s.name}</span>
              <span className="timecode hidden truncate text-[13px] text-ink-3 sm:block">{s.slug}.{rootDomain}</span>
              {unfinished ? <span className="text-[13px] text-ink underline underline-offset-4">{fr.onboarding.resume}</span> : <StatusLabel status={s.status} />}
            </Link>
          </li>
          );
        })}
      </ul>
    </div>
  );
}
